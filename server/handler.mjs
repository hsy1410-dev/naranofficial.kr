import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  get,
  list,
  put,
  mutate,
  publicData,
  rateLimit,
  audit,
  isLocal,
  firebaseConfigured,
} from './store.mjs'
import { checkOrigin, clientIp, login, logout, passwordConfigured, requireAdmin } from './auth.mjs'
import {
  consultationSchema,
  articleSchema,
  settingsSchema,
  updateSchema,
  parse,
  HttpError,
} from './validation.mjs'
import { deliver, integrationConfig } from './integrations.mjs'
import { serveLocalMedia, uploadImage, deleteUnusedImage } from './media.mjs'
import { sitemap } from './render.mjs'
import { articleUrls, indexNowEnabled, notifySearchEngines } from './seo.mjs'
import { attribution, companyDetail, landingData, referenceAdmin, requestPublicData } from './reference.mjs'

// 업로드의 base64 오버헤드와 업체 본문 크기를 고려하되, 요청을 읽는 중에도 상한을 검사합니다.
async function body(req) {
  // Vercel rewrite의 쿼리와 끝 슬래시는 용량 제한 판정에서 제외합니다.
  const path = new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '')
  const max =
    path === '/api/admin/upload'
      ? 4500000
      : /^\/api\/admin\/companies(?:\/[^/]+)?$/.test(path)
        ? 800000
        : 64000
  if (req.body) {
    if (Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(req.body)) > max)
      throw new HttpError(413, '요청이 너무 큽니다.')
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body)
      } catch {
        throw new HttpError(400, 'JSON 형식을 확인해 주세요.')
      }
    }
    return req.body
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    bytes += buffer.length
    if (bytes > max) throw new HttpError(413, '요청이 너무 큽니다.')
    chunks.push(buffer)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch {
    throw new HttpError(400, 'JSON 형식을 확인해 주세요.')
  }
}
function json(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  try {
    const url = new URL(req.url, 'http://localhost'),
      path = url.pathname.replace(/\/$/, '')
    const method = req.method
    if (!['GET', 'POST', 'PATCH', 'DELETE', 'PUT'].includes(method))
      throw new HttpError(405, '지원하지 않는 요청입니다.')
    if (method !== 'GET') checkOrigin(req)
    if ((path === '/api/sitemap' || path === '/sitemap.xml') && method === 'GET')
      return await sitemap(req, res)
    if (path.startsWith('/api/media/') && method === 'GET')
      return await serveLocalMedia(path.split('/').pop(), res)
    if (path === '/api/config' && method === 'GET')
      return json(res, 200, {
        localPreview: isLocal() && !firebaseConfigured(),
        firebaseConfigured: firebaseConfigured(),
        passwordConfigured:
          isLocal() || firebaseConfigured()
            ? await passwordConfigured()
            : Boolean(process.env.ADMIN_PASSWORD_HASH),
        integrations: integrationConfig(),
      })
    if (path === '/api/content' && method === 'GET')
      return json(res, 200, await requestPublicData(url.searchParams.get('path') || '/'))
    if (path.startsWith('/api/companies/') && method === 'GET') {
      const value = await companyDetail(path.slice('/api/companies/'.length))
      if (!value) throw new HttpError(404, '등록된 업체 정보를 찾을 수 없습니다.')
      return json(res, 200, value)
    }
    if (path.startsWith('/api/landing/') && method === 'GET') {
      const value = await landingData(path.slice('/api/landing/'.length))
      if (!value) throw new HttpError(404, '유효한 광고 링크가 아닙니다.')
      return json(res, 200, value)
    }
    // 같은 접수번호·같은 내용은 기존 결과를 반환합니다. 내용이 달라지면 충돌로 처리합니다.
    if (path === '/api/consultation' && method === 'POST') {
      const payload = parse(consultationSchema, await body(req)),
        { requestId, ...fields } = payload
      delete fields.consent
      delete fields.website
      const hash = createHash('sha256').update(JSON.stringify(fields)).digest('hex')
      const existing = await get('consultationRequests', requestId)
      if (existing) {
        if (existing.requestHash !== hash)
          throw new HttpError(409, '접수 내용이 변경되었습니다. 페이지를 새로고침한 후 다시 신청해 주세요.')
        return json(res, 200, { id: requestId, localPreview: isLocal() && !firebaseConfigured() })
      }
      await rateLimit('submit:' + clientIp(req), 5, 15 * 60 * 1000)
      const tracking = await attribution(fields, req.headers.origin)
      const now = new Date().toISOString()
      const delivery = { status: 'pending', attempts: 0 }
      // 앞선 조회 이후 동시에 도착한 요청도 다시 비교하고, 외부 알림보다 먼저 저장합니다.
      await mutate('consultationRequests', requestId, (old) => {
        if (old) {
          if (old.requestHash !== hash) throw new HttpError(409, '동일 접수번호의 내용이 다릅니다.')
          return old
        }
        return {
          id: requestId,
          ...fields,
          ...tracking,
          requestHash: hash,
          consentAt: now,
          consentVersion: '2026-09-28',
          createdAt: now,
          updatedAt: now,
          status: 'new',
          priority: 'normal',
          assignee: '',
          notes: [],
          deliveries: { telegram: { ...delivery }, sheets: { ...delivery } },
        }
      })
      try {
        // 요청 처리 중 채널별 전송을 기다립니다. 별도 큐나 백그라운드 재시도 작업은 없습니다.
        await deliver(requestId)
      } catch {
        console.error('[consultation] delivery state update failed; request preserved:', requestId)
      }
      return json(res, 201, { id: requestId, localPreview: isLocal() && !firebaseConfigured() })
    }
    if (['/api/admin/login', '/api/admin/setup'].includes(path) && method === 'POST') {
      const data = await body(req)
      return json(res, 200, await login(req, res, data.password, path.endsWith('setup')))
    }
    if (path === '/api/admin/logout' && method === 'POST') {
      await logout(req, res)
      return json(res, 200, { ok: true })
    }
    if (!path.startsWith('/api/admin/')) throw new HttpError(404, '요청한 경로를 찾을 수 없습니다.')
    // 이 지점 아래의 관리자 API는 모두 서버 세션 검증을 통과해야 합니다.
    const identity = await requireAdmin(req)
    const referenceResult = await referenceAdmin(path, method, url, () => body(req), req)
    if (referenceResult) return json(res, method === 'POST' ? 201 : 200, referenceResult)
    if (path === '/api/admin/media' && method === 'DELETE') {
      const data = parse(z.object({ url: z.string().max(1500) }).strict(), await body(req))
      return json(res, 200, { warning: await deleteUnusedImage(data.url) })
    }
    if (path === '/api/admin/upload' && method === 'POST') {
      const data = await body(req)
      return json(res, 201, await uploadImage(data.data))
    }
    if (path === '/api/admin/me' && method === 'GET') return json(res, 200, identity)
    // 상담 관리 API는 유지하지만 현재 관리자 메뉴에는 대응하는 관리 화면이 없습니다.
    if (path === '/api/admin/consultations' && method === 'GET') {
      const rows = await list('consultationRequests')
      return json(
        res,
        200,
        rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      )
    }
    const consultationMatch = path.match(/^\/api\/admin\/consultations\/([a-f0-9-]{36})(\/retry)?$/)
    if (consultationMatch) {
      const id = consultationMatch[1]
      if (consultationMatch[2] && method === 'POST') {
        const data = parse(
          z.object({ channel: z.enum(['telegram', 'sheets']), confirmUncertain: z.boolean().optional() }),
          await body(req),
        )
        const current = await get('consultationRequests', id)
        if (!current) throw new HttpError(404, '접수를 찾을 수 없습니다.')
        // 응답을 못 받았어도 외부 서비스에 도착했을 수 있어, 수신 확인 후에만 재전송을 허용합니다.
        const channel = current.deliveries[data.channel]
        if ((channel.status === 'uncertain' || channel.status === 'processing') && !data.confirmUncertain)
          throw new HttpError(409, '중복 전송 가능성이 있습니다. 수신 내역을 확인한 뒤 다시 시도해 주세요.')
        const deliveries = await deliver(id, [data.channel])
        await audit('연동 재시도', id, data.channel)
        return json(res, 200, deliveries)
      }
      if (method === 'PATCH') {
        const { note, ...patch } = parse(updateSchema, await body(req))
        const record = await mutate('consultationRequests', id, (r) => {
          if (!r) throw new HttpError(404, '접수를 찾을 수 없습니다.')
          return {
            ...r,
            ...patch,
            updatedAt: new Date().toISOString(),
            notes: note
              ? [
                  ...r.notes,
                  { id: randomUUID(), text: note, author: '관리자', createdAt: new Date().toISOString() },
                ]
              : r.notes,
            deliveries:
              'status' in patch || 'assignee' in patch
                ? { ...r.deliveries, sheets: { ...r.deliveries.sheets, status: 'pending' } }
                : r.deliveries,
          }
        })
        await audit(note ? '상담 메모 등록' : '상담 정보 변경', id, Object.keys(patch).join(', '))
        // 상태·담당자 수정은 Sheets만 다시 동기화하고 Telegram 신규 알림은 반복하지 않습니다.
        if ('status' in patch || 'assignee' in patch) {
          try {
            await deliver(id, ['sheets'])
          } catch {
            console.error('[consultation] sheet sync pending:', id)
          }
        }
        return json(res, 200, (await get('consultationRequests', id)) || record)
      }
      if (method === 'DELETE') {
        await mutate('consultationRequests', id, () => null)
        await audit('상담 개인정보 삭제', id)
        return json(res, 200, { ok: true })
      }
    }
    if (path === '/api/admin/content' && method === 'GET') return json(res, 200, await publicData(true))
    if (path === '/api/admin/content' && method === 'PUT') {
      const article = parse(articleSchema, await body(req))
      const saved = { ...article, updatedAt: new Date().toISOString() }
      await put('siteContent', article.id, saved)
      await audit('콘텐츠 저장', article.id, article.published ? '공개' : '비공개')
      await notifySearchEngines(articleUrls(saved))
      return json(res, 200, saved)
    }
    const contentMatch = path.match(/^\/api\/admin\/content\/([a-z0-9-]+)$/)
    if (contentMatch && method === 'DELETE') {
      // 삭제 알림에 쓸 주소를 알기 위해 지우기 전 글 종류를 확인합니다.
      const old = indexNowEnabled()
        ? (await publicData(true)).articles.find((a) => a.id === contentMatch[1])
        : null
      // 문서 자체를 없애면 기본 콘텐츠가 다시 보이므로 삭제 표식을 저장합니다.
      await put('siteContent', contentMatch[1], { id: contentMatch[1], deleted: true, published: false })
      await audit('콘텐츠 삭제', contentMatch[1])
      if (old) await notifySearchEngines(articleUrls(old))
      return json(res, 200, { ok: true })
    }
    if (path === '/api/admin/settings' && method === 'PUT') {
      const settings = parse(settingsSchema, await body(req))
      await put('siteSettings', 'main', settings)
      await audit('사이트 설정 변경', 'main')
      return json(res, 200, settings)
    }
    if (path === '/api/admin/audit' && method === 'GET') {
      const logs = await list('auditLogs')
      return json(res, 200, logs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200))
    }
    if (path === '/api/admin/integrations' && method === 'GET')
      return json(res, 200, {
        configured: integrationConfig(),
        localPreview: isLocal() && !firebaseConfigured(),
      })
    throw new HttpError(404, '요청한 경로를 찾을 수 없습니다.')
  } catch (e) {
    // 예상하지 못한 내부 오류의 상세값은 공개 응답에 포함하지 않습니다.
    const status = e instanceof HttpError ? e.status : 500
    if (status >= 500) console.error('[api]', req.method, req.url, e.name, e.code || 'server_error')
    return json(res, status, {
      error: e instanceof HttpError ? e.message : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    })
  }
}
