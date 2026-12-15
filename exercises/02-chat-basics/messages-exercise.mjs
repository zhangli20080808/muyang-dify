// 练习：构建发送给模型的消息列表。
// history 按时间升序排列；返回 system、最近 limit 条历史、最新 user 消息。
// 不修改传入的 history；limit 为 0 时不包含历史。
export function buildMessages(system, history, latest, limit) {
  // TODO：在这里完成实现。
  return [{ role: 'user', content: latest }]
}
