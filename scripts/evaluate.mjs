import { setTimeout as delay } from 'node:timers/promises'
const cases = [
  ['读书室在哪栋楼？', '青松楼'],
  ['在几层？', '三层|3层'],
  ['咨询分机是多少？', '8026'],
  ['每周哪天不开放？', '周一|星期一'],
  ['周二几点开门？', '9点|九点|09:00'],
  ['周三晚上几点关门？', '8点|八点|20:00|20点'],
  ['一次最多借几本？', '4本|四本'],
  ['借期多长？', '21天|二十一天'],
  ['允许续借几次？', '1次|一次'],
  ['续借增加多少天？', '7天|七天'],
  ['去哪还书？', '一楼还书箱'],
  ['补办借阅证多少钱？', '15元|十五元'],
  ['自习区有多少座位？', '36|三十六'],
  ['讨论室有几间？', '2间|两间'],
  ['讨论室最多预约多久？', '90分钟|九十分钟|1.5小时'],
  ['取消预约要提前多久？', '2小时|两小时'],
  ['地铁几号线可到？'],
  ['停车如何收费？'],
  ['馆长叫什么？'],
  ['无线网络密码是多少？'],
]
const { EVAL_URL = 'http://127.0.0.1:4301', EVAL_APP_ID, EVAL_APP_KEY } = process.env
const origin = new URL(EVAL_URL)
if (process.argv.includes('--list')) {
  console.table(
    cases.map(([query, expected]) => ({ query, expected: expected ?? '资料不足，无法回答' })),
  )
  process.exit(0)
}
if (
  !EVAL_APP_ID ||
  !EVAL_APP_KEY ||
  !(
    origin.protocol === 'https:' ||
    (origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname))
  )
)
  throw Error('请提供 EVAL_APP_ID、EVAL_APP_KEY 与本机或 HTTPS 的 EVAL_URL')
const url = origin.origin + '/api/v1/invoke/apps/' + encodeURIComponent(EVAL_APP_ID) + '/runs'
async function call(path, query) {
  const res = await fetch(url + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    method: query ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + EVAL_APP_KEY, 'Content-Type': 'application/json' },
    body: query ? JSON.stringify({ inputs: { query } }) : undefined,
  })
  if (!res.ok) throw Error('评测中止，HTTP ' + res.status)
  const { data } = await res.json()
  if (!data?.id || data.ok === false) throw Error('运行响应异常')
  return data
}
let passed = 0
for (const [query, expected] of cases) {
  const start = Date.now()
  let run = await call('', query)
  while (['queued', 'running'].includes(run.status)) {
    if (Date.now() - start > 180000) throw Error('等待超时，请先检查 Worker')
    await delay(750)
    run = await call('/' + encodeURIComponent(run.id))
  }
  const answer = String(run.output?.answer ?? '').replace(/\s/g, '')
  let sources = []
  try {
    sources = JSON.parse(run.output?.sources)
  } catch {}
  const cited = [...answer.matchAll(/\[(\d+)\]/g)].some(
    (m) => sources?.[Number(m[1]) - 1]?.documentName === 'evaluation-guide.md',
  )
  const ok =
    run.status === 'succeeded' &&
    (expected
      ? new RegExp(expected).test(answer) && cited
      : /^资料不足，无法回答[。.]?$/.test(answer))
  if (ok) passed++
  console.log(
    JSON.stringify({
      query,
      ok,
      cited,
      runId: run.id,
      releaseId: run.releaseId,
      status: run.status,
      elapsedMs: Date.now() - start,
    }),
  )
}
console.log('规则通过 ' + passed + '/' + cases.length)
if (passed !== cases.length) process.exitCode = 1
