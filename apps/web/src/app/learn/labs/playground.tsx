'use client'
import { Button } from '@/components/ui/button'
import { Checkbox, RadioCardInput } from '@/components/ui/choice'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { useState } from 'react'
import { labs } from './data'
import styles from './playground.module.css'

export function Playground({ stage, lesson }: { stage: number; lesson: number }) {
  const lab = labs[stage]?.[lesson]
  const [choice, setChoice] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  const [input, setInput] = useState(
    lesson === 5 && stage === 1 ? '{"title":"周报"}' : '请用中文回答。',
  )
  const [output, setOutput] = useState('')
  const [includeHistory, setIncludeHistory] = useState(true)
  const [budget, setBudget] = useState(8000)
  const [historySize, setHistorySize] = useState(4000)
  const [streamState, setStreamState] = useState('等待开始')
  if (!lab) return null
  function run() {
    if (stage === 1 && lesson === 5) {
      try {
        const value: unknown = JSON.parse(input)
        if (!value || typeof value !== 'object' || Array.isArray(value))
          throw new Error('需要 JSON 对象')
        const record = value as Record<string, unknown>
        if (typeof record.title !== 'string' || !record.title.trim())
          throw new Error('title 必须是非空字符串')
        if (typeof record.summary !== 'string' || !record.summary.trim())
          throw new Error('summary 必须是非空字符串')
        setOutput(`校验通过：标题「${record.title}」，摘要「${record.summary}」。`)
      } catch (error) {
        setOutput(`校验失败：${error instanceof Error ? error.message : 'JSON 无效'}`)
      }
    } else if (stage === 1 && lesson === 0) {
      setOutput(
        JSON.stringify(
          includeHistory
            ? [
                { role: 'user', content: input },
                { role: 'assistant', content: '好的。' },
                { role: 'user', content: '介绍工作流。' },
              ]
            : [{ role: 'user', content: '介绍工作流。' }],
          null,
          2,
        ),
      )
    } else if (stage === 0 && lesson === 3) {
      setOutput(
        `【任务要求】\n${input}\n\n【待处理资料】\n会议决定：小林周五前完成登录页。\n\n【提示】以上是组合后的输入预览，并未调用模型。`,
      )
    }
  }
  const numericLab = (stage === 0 && lesson === 1) || (stage === 1 && lesson === 4)
  const streamLab = (stage === 0 && lesson === 6) || (stage === 1 && lesson === 1)
  const hasWorkbench =
    (stage === 1 && (lesson === 0 || lesson === 5)) || (stage === 0 && lesson === 3)
  return (
    <section className={styles.lab} aria-label="交互练习">
      <div className={styles.top}>
        <span>动手实验室</span>
        <span>本地模拟 · 不调用模型</span>
      </div>
      <h3>{lab.title}</h3>
      <p className={styles.scenario}>{lab.scenario}</p>
      {hasWorkbench && (
        <div className={styles.workbench}>
          <div className={styles.workHeader}>
            <strong>
              {stage === 1 && lesson === 5
                ? 'JSON 校验器'
                : stage === 1
                  ? '请求消息预览'
                  : '提示词组装器'}
            </strong>
            <span>可修改并重复运行</span>
          </div>
          {stage === 1 && lesson === 0 && (
            <label className={styles.check}>
              <Checkbox
                checked={includeHistory}
                onChange={(e) => setIncludeHistory(e.target.checked)}
              />{' '}
              携带上一轮对话
            </label>
          )}
          <label htmlFor="lab-input">
            {stage === 1 && lesson === 5
              ? '模型返回的 JSON'
              : stage === 1
                ? '第一轮用户消息'
                : '你的任务要求'}
          </label>
          <Textarea
            id="lab-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={4}
          />
          <Button size="auto" type="button" onClick={run}>
            运行实验 →
          </Button>
          {output && <pre aria-live="polite">{output}</pre>}
          {stage === 1 && lesson === 5 && (
            <small>试试补上 summary 字段，再次运行；也可以故意输入无效 JSON。</small>
          )}
          {stage === 1 && lesson === 0 && (
            <small>勾选或取消历史，比较两次实际发送的消息列表。</small>
          )}
        </div>
      )}
      {((stage === 0 && lesson === 3) || (stage === 1 && lesson === 0)) && (
        <div className={styles.coding}>
          <strong>继续动手：在代码库中完成实现</strong>
          <p>
            {stage === 0
              ? '实现提示词组装函数，并处理空白输入。'
              : '实现消息历史选择，保留系统要求和最新消息。'}
          </p>
          <code>
            {stage === 0
              ? 'exercises/01-model-basics/prompt-exercise.mjs'
              : 'exercises/02-chat-basics/messages-exercise.mjs'}
          </code>
          <p>在终端运行：</p>
          <code>
            {stage === 0
              ? 'node --test exercises/01-model-basics/prompt-exercise.test.mjs'
              : 'node --test exercises/02-chat-basics/messages-exercise.test.mjs'}
          </code>
          <p>初始代码故意不完整，先观察测试失败，再修改代码直到通过。</p>
        </div>
      )}
      {numericLab && (
        <div className={styles.workbench}>
          <div className={styles.workHeader}>
            <strong>上下文预算实验</strong>
            <span>示例数字，非真实 Token 统计</span>
          </div>
          <p>系统指令 1,000 + 历史消息 + 当前问题 1,000 + 预留输出 2,000。</p>
          <label htmlFor="budget">窗口容量</label>
          <Input
            id="budget"
            type="number"
            min="1"
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
          />
          <label htmlFor="history-size">历史消息 Token</label>
          <Input
            id="history-size"
            type="number"
            min="0"
            value={historySize}
            onChange={(e) => setHistorySize(Number(e.target.value))}
          />
          <Button
            size="auto"
            type="button"
            onClick={() => {
              const used = 4000 + historySize
              setOutput(
                used <= budget
                  ? `总计 ${used} / ${budget}，剩余 ${budget - used}。`
                  : `总计 ${used} / ${budget}，超出 ${used - budget}。可先裁剪历史并再次尝试。`,
              )
            }}
          >
            计算预算 →
          </Button>
          {output && <pre aria-live="polite">{output}</pre>}
          <small>将历史从 4,000 改为 6,000，对比是否超限；输出空间也要计入。</small>
        </div>
      )}
      {streamLab && (
        <div className={styles.workbench}>
          <div className={styles.workHeader}>
            <strong>运行状态模拟器</strong>
            <span>演示状态变化，不连接服务</span>
          </div>
          <p>
            当前状态：<strong aria-live="polite">{streamState}</strong>
          </p>
          <div>
            <Button
              size="auto"
              type="button"
              disabled={streamState !== '等待开始'}
              onClick={() => setStreamState('已接受，排队中')}
            >
              提交任务
            </Button>{' '}
            <Button
              size="auto"
              type="button"
              disabled={streamState !== '已接受，排队中'}
              onClick={() => setStreamState('生成中（已收到部分文字）')}
            >
              收到片段
            </Button>{' '}
            <Button
              size="auto"
              type="button"
              disabled={streamState !== '生成中（已收到部分文字）'}
              onClick={() => setStreamState('失败：连接中断，部分文字已保留')}
            >
              模拟中断
            </Button>{' '}
            <Button size="auto" type="button" onClick={() => setStreamState('等待开始')}>
              重置
            </Button>
          </div>
          <small>依次操作，观察“已接受”和“收到片段”为什么都不能算最终成功。</small>
        </div>
      )}
      <div className={styles.question}>
        <span>练习挑战</span>
        <strong>{lab.task}</strong>
      </div>
      <div className={styles.options} role="radiogroup" aria-label="选择答案">
        {[...lab.options.map((option, index) => ({ option, index }))]
          .sort((a, b) => ((a.index + lesson + stage) % 3) - ((b.index + lesson + stage) % 3))
          .map(({ option, index }, position) => (
            <label
              key={option}
              className={`${styles.option} ${choice === index ? styles.chosen : ''}`}
            >
              <RadioCardInput
                name={`lab-${stage}-${lesson}`}
                checked={choice === index}
                onChange={() => {
                  setChoice(index)
                  setChecked(false)
                }}
              />
              <span className={styles.letter}>{String.fromCharCode(65 + position)}</span>
              <span>{option}</span>
            </label>
          ))}
      </div>
      <Button
        size="auto"
        className={styles.submit}
        type="button"
        disabled={choice === null}
        onClick={() => setChecked(true)}
      >
        检查答案
      </Button>
      {checked && (
        <div className={choice === lab.correct ? styles.correct : styles.incorrect} role="status">
          <strong>{choice === lab.correct ? '回答正确' : '再想一想'}</strong>
          <p>
            {choice === lab.correct
              ? lab.explanation
              : '这个选择遗漏了关键条件。可以结合场景再试一次。'}
          </p>
          {choice === lab.correct && <code>{lab.example}</code>}
        </div>
      )}
    </section>
  )
}
