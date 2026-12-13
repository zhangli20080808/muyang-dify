import records from '../../../generated/development.json'
import { EndpointCard } from './learning-api'
import { CodeTabs } from '../reader/code-block'
import { OpenApiDownload } from './learning-ui'

export const authApis = records.apis.filter(({ path }) => path.startsWith('/api/v1/auth/'))
export const authOpenApi = '/openapi/phase-01.json'
export const authErrors = [
  {
    status: 400,
    code: 'INVALID_INPUT',
    title: '参数未通过校验',
    source: 'auth/dto/auth.schema.ts',
    hint: '检查字段、长度、邮箱格式及额外字段。',
  },
  {
    status: 401,
    code: 'INVALID_CREDENTIALS',
    title: '邮箱或密码错误',
    source: 'auth/auth.service.ts',
    hint: '检查账号和密码。',
  },
  {
    status: 401,
    code: 'UNAUTHENTICATED',
    title: '登录令牌失效',
    source: 'auth/token.service.ts',
    hint: '检查 Bearer 请求头、JWT 是否过期及会话是否已撤销。',
  },
  {
    status: 409,
    code: 'EMAIL_ALREADY_REGISTERED',
    title: '该邮箱已注册',
    source: 'auth/auth.service.ts',
    hint: '使用已有账号登录。',
  },
  {
    status: 429,
    code: 'RATE_LIMITED',
    title: '尝试次数过多',
    source: 'auth/rate-limit.service.ts',
    hint: '等待当前 IP 对应动作的计数窗口结束。',
  },
] as const

const user = { id: 'USER_ID', name: '学习用户', email: 'learner@example.com' }
const credentials = { email: user.email, password: 'YOUR_TEST_PASSWORD' }
const token = { user, accessToken: 'ACCESS_TOKEN', tokenType: 'Bearer', expiresIn: 31536000 }
const requestId = 'REQUEST_ID'
const json = (value: unknown) => JSON.stringify(value, null, 2)

const examples = {
  register: {
    status: 201,
    request: json({ name: user.name, ...credentials }),
    response: json({ data: token, requestId }),
    error: authErrors[3],
    message: '该邮箱已注册，请直接登录',
  },
  login: {
    status: 200,
    request: json(credentials),
    response: json({ data: token, requestId }),
    error: authErrors[1],
    message: '邮箱或密码错误',
  },
  me: {
    status: 200,
    request: 'Authorization: Bearer ACCESS_TOKEN',
    response: json({ data: { user }, requestId }),
    error: authErrors[2],
    message: '登录令牌已失效',
  },
  logout: {
    status: 204,
    request: 'Authorization: Bearer ACCESS_TOKEN',
    response: 'HTTP 204 No Content',
    error: authErrors[2],
    message: '登录令牌已失效',
  },
}

export function AuthApi() {
  return (
    <>
      <div className="grid gap-4">
        {authApis.map((api) => {
          const operation = api.path.split('/').at(-1) as keyof typeof examples
          const example = examples[operation]
          if (!example) return null
          return (
            <EndpointCard key={api.path} api={api} status={example.status}>
              {operation === 'login' || operation === 'register' ? (
                <ul className="text-sm">
                  {operation === 'register' && (
                    <li>
                      <code>name</code> 去首尾空白，2–40 字符。
                    </li>
                  )}
                  <li>
                    <code>email</code> 去首尾空白且最多 254 字符，业务层转为小写。
                  </li>
                  <li>
                    <code>password</code> {operation === 'login' ? '1–256' : '12–128'}{' '}
                    字符，保留空白；拒绝额外字段。
                  </li>
                </ul>
              ) : (
                <div className="mb-3 text-sm text-muted-foreground">
                  携带 Bearer 请求头，无需请求体。
                  {operation === 'logout' && '成功返回 204，无响应体。'}
                </div>
              )}
              <CodeTabs
                label={api.title + '示例'}
                examples={[
                  {
                    id: 'request',
                    title: '请求示例',
                    text: example.request,
                    language: operation === 'login' || operation === 'register' ? 'json' : 'text',
                  },
                  {
                    id: 'success',
                    title: '成功响应',
                    text: example.response,
                    language: example.status === 204 ? 'text' : 'json',
                  },
                  {
                    id: 'error',
                    title: '常见错误响应',
                    text: json({
                      error: { code: example.error.code, message: example.message },
                      requestId,
                    }),
                    language: 'json',
                    label: `HTTP ${example.error.status} · JSON`,
                  },
                ]}
              />
            </EndpointCard>
          )
        })}
      </div>
      <div className="mt-4">
        <OpenApiDownload href={authOpenApi} />
      </div>
      <div className="mt-3 text-sm text-muted-foreground">
        令牌有效期为 365 天。当前无 refresh token，过期后重新登录。
      </div>
    </>
  )
}
