'use client'
import { useState } from 'react'
import styles from './study.module.css'

const stages = [
  [
    '01',
    '认识大模型应用',
    '理解模型调用，从一次请求开始。',
    [
      'AI 应用的组成',
      'Token 与上下文',
      '模型的能力与局限',
      '提示词基础',
      '模型参数',
      '一次模型调用',
      '流式输出与错误处理',
      '阶段练习',
    ],
  ],
  [
    '02',
    'AI 对话应用',
    '从单次请求走向连续对话。',
    [
      '单轮与多轮对话',
      '聊天界面与流式体验',
      '服务端代理与密钥管理',
      '会话与消息存储',
      '上下文管理',
      '结构化输出',
      '阶段实战',
    ],
  ],
  [
    '03',
    '知识库与 RAG',
    '让回答有资料可循。',
    [
      '为什么需要 RAG',
      '文档入库链路',
      'Embedding 与向量检索',
      '文档切分',
      '检索到回答',
      '来源与引用',
      '召回测试与基础评估',
      '检索增强方向',
      '阶段实战',
    ],
  ],
  [
    '04',
    '工具调用与智能体',
    '让模型在受控范围内使用工具。',
    [
      '工作流与智能体',
      '工具调用原理',
      '第一个工具调用 Demo',
      '在平台中接入工具',
      '多步骤任务与状态',
      '确认与安全边界',
      '失败与恢复',
      '阶段实战',
    ],
  ],
  [
    '05',
    '评测与生产工程',
    '让效果可衡量，让问题可定位。',
    [
      '为什么需要评测',
      '建立基础评测集',
      '提示词与模型对比',
      'RAG 质量评测',
      '运行日志与可观测性',
      '成本与延迟',
      '可靠性与安全',
      '部署与监控',
      '阶段实战',
    ],
  ],
  [
    '06',
    '毕业项目',
    '从一个真实问题走向完整作品。',
    ['确定业务场景与用户', '设计方案', '分步实现', '测试与评测', '部署与交付', '项目复盘与展示'],
  ],
] as const

const lessons = [
  [
    [
      '大模型应用结合用户输入、上下文与模型生成。',
      '画出从用户输入到回答的链路，标注每个环节的职责。',
    ],
    [
      'Token 是模型处理文本的单位；上下文窗口限制一次请求可处理的信息量。',
      '比较短问题和长背景的用量，记录历史变长时的变化。',
    ],
    [
      '模型擅长生成和归纳，但可能自信地给出错误内容。',
      '准备一个需要最新事实的问题，检查回答与权威资料是否一致。',
    ],
    [
      '清楚描述任务、背景、约束和期望输出，有助于模型理解目标。',
      '给同一个任务编写两版提示词，对比输出并记录差别。',
    ],
    [
      '生成参数影响输出行为，具体支持情况取决于模型供应商。',
      '查看织流模型节点中可配置的参数，改变一项并比较结果。',
    ],
    [
      '请求会经过前端、API、队列、Worker 和模型服务。',
      '从运行页面出发，沿开发记录中的执行链路标出数据流。',
    ],
    [
      '流式响应允许逐步显示内容；取消、超时和失败需要单独处理。',
      '运行工作流并观察输出、节点状态与取消操作的反馈。',
    ],
    [
      '把模型、提示词、上下文与输出组成一个可验证的应用。',
      '选一个具体任务，调整提示词并记录结果、用量和需要核对的地方。',
    ],
  ],
  [
    ['多轮对话依赖应用提交合适的消息历史。', '构造两轮问题，比较包含与不包含历史时的结果。'],
    [
      '聊天界面需要表达发送、生成中、完成和失败等状态。',
      '绘制消息状态变化，观察现有运行面板的反馈。',
    ],
    [
      '密钥应保存在服务端；前端通过受控接口发起请求。',
      '追踪织流模型连接的保存和使用路径，不复制或输出密钥。',
    ],
    [
      '持久化会话需要关联用户、会话和有序消息。',
      '设计两张草图表并说明权限与排序规则，核对项目现状。',
    ],
    [
      '上下文有限，应根据任务保留相关历史并控制成本。',
      '设计一个截断策略，说明如何保留重要信息及验证其效果。',
    ],
    [
      '结构化输出让下游程序使用模型返回的数据，但仍需校验。',
      '设计一个包含标题和摘要的 JSON 结构，列出缺失字段的处理方式。',
    ],
    [
      '综合消息管理、模型调用与界面状态，构建连续对话体验。',
      '先检查织流现有能力，再绘制多轮对话的最小实现与验收场景。',
    ],
  ],
  [
    [
      'RAG 在生成前检索外部资料，帮助回答使用特定知识。',
      '用公司制度问答画出检索、生成与来源展示的流程。',
    ],
    [
      '入库包含上传、切分、向量化和索引，可能异步失败。',
      '在知识库上传示例文本，观察状态并查看原文和切片。',
    ],
    [
      'Embedding 将文本映射为向量，可用于寻找语义相近的内容。',
      '对同一知识库提出不同措辞的问题，比较召回片段。',
    ],
    ['切分方式影响片段上下文和检索精度。', '查看实际切片，找出一句话跨切片时可能出现的问题。'],
    [
      '检索结果可以作为模型上下文，最终输出回答和来源。',
      '追踪知识节点、模型节点与结束节点之间的数据传递。',
    ],
    [
      '来源帮助核对答案，但返回来源并不自动保证答案正确。',
      '对照回答与命中片段，检查结论是否真的有依据。',
    ],
    [
      '评估检索要分别观察相关资料是否被召回和回答是否正确。',
      '准备五个问题和预期片段，记录命中、遗漏和错误回答。',
    ],
    [
      '关键词、向量混合检索与重排各自解决不同类型的召回问题。',
      '找一个精确关键词查询与一个语义查询，分析单一检索可能的不足。',
    ],
    [
      '完整知识助手需要从资料到引用的可验证链路。',
      '上传测试资料，创建知识工作流，用问题集检查答案和来源。',
    ],
  ],
  [
    [
      '工作流按预设图执行；智能体可依据上下文选择下一步。',
      '画出固定流程与模型选择工具两种执行路径。',
    ],
    [
      '工具调用由模型提出结构化请求，应用验证参数并执行。',
      '画出模型请求工具、执行工具和返回结果的消息顺序。',
    ],
    [
      '工具调用需要明确工具名称、参数、执行结果和错误。',
      '设计一个查询库存的模拟工具，写出一次成功和一次失败的输入输出。',
    ],
    ['工具接入应考虑权限、参数校验和运行状态。', '检查现有执行引擎，列出接入模拟工具需要的组件。'],
    [
      '多步骤任务需要管理中间结果、步骤上限和结束条件。',
      '设计一个先查询再汇总的两步任务，列出状态变化。',
    ],
    [
      '涉及外部写操作的工具应设置权限与必要的用户确认。',
      '为查询、发送和删除三种工具分别设计确认规则。',
    ],
    ['工具可能超时、返回错误或被重复请求。', '列出超时和重复执行时的用户反馈与恢复方式。'],
    [
      '智能体实践应覆盖工具选择、执行、结果和异常。',
      '设计一个使用业务工具的助手，列出成功、拒绝和失败验收案例。',
    ],
  ],
  [
    ['评测把预期行为变成可重复检查的案例。', '为知识问答写三个问题和可检查的预期结果。'],
    [
      '评测集需要覆盖正常问题、无答案与边界输入。',
      '创建一个小表格，记录输入、预期、实际结果与备注。',
    ],
    [
      '对比配置时应保持输入和评价标准一致。',
      '用同一问题集比较两版提示词，记录差异而非只看单个结果。',
    ],
    [
      'RAG 的召回和生成可能各自失败，应该分别检查。',
      '对一条错误回答判断是没有召回资料还是生成时误读资料。',
    ],
    [
      '运行记录和节点事件能帮助定位失败发生的阶段。',
      '查看一次运行历史，记录模型节点状态和可见的用量。',
    ],
    [
      '输入输出长度、调用次数和模型选择都会影响用量与延迟。',
      '对比两次运行的 Token 和耗时，说明可能的原因。',
    ],
    [
      '生产系统需要控制权限、保护凭据并审视不可信输入。',
      '检查一次知识问答中用户输入、文档内容和密钥各自的边界。',
    ],
    [
      '部署后需要确认服务可用，并能定位常见故障。',
      '依据项目开发文档列出启动依赖和一次健康检查步骤。',
    ],
    [
      '评测需要留下可复核的输入、结果和结论。',
      '为一个已有工作流运行五个案例，汇总失败和下一步改进。',
    ],
  ],
  [
    [
      '明确使用者和问题，才能判断项目是否有价值。',
      '写下目标用户、一个具体任务和可观察的成功标准。',
    ],
    [
      '技术方案应说明界面、服务、模型和数据如何协作。',
      '画出方案并标注哪些使用织流已有能力，哪些需要开发。',
    ],
    ['把项目拆成可验证的最小步骤，逐步交付。', '将场景拆成三个可独立验证的里程碑。'],
    [
      '测试覆盖程序行为，评测关注模型输出是否满足任务。',
      '准备正常、异常和无答案案例，分别写出验收标准。',
    ],
    ['交付需要可运行的环境说明和故障排查入口。', '根据项目实际部署方式编写启动、验证和排查清单。'],
    ['复盘应展示问题、方案、验证结果和局限。', '写一页项目说明，区分已完成能力和后续计划。'],
  ],
] as const

export default function LearnPage() {
  const [answer, setAnswer] = useState('')
  const [show, setShow] = useState(false)
  const [selected, setSelected] = useState<[number, number] | null>(null)
  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <a href="/">← 返回工作台</a>
        <a href="/development">开发记录 ↗</a>
      </header>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <span className={styles.eyebrow}>LEARNING PATH</span>
          <strong>AI 全栈学习</strong>
          <a href="#overview">学习总览</a>
          <a href="#lesson" onClick={() => setSelected(null)}>
            第一课 · 认识 AI 应用
          </a>
          <span className={styles.sideNote}>在织流里学习，在实践中建立自己的理解。</span>
        </aside>
        <div>
          <section className={styles.hero} id="overview">
            <div>
              <span className={styles.eyebrow}>YOUR AI ENGINEERING JOURNEY</span>
              <h1>
                在实践中，
                <br />
                <em>学会构建 AI 应用。</em>
              </h1>
              <p>
                以织流为练习场，从模型调用到知识库、智能体与评测，一步一步构建完整的 AI 全栈能力。
              </p>
              <a className={styles.primary} href="#lesson" onClick={() => setSelected(null)}>
                开始第一课 <span>→</span>
              </a>
            </div>
            <div className={styles.heroArt} aria-hidden="true">
              <span>✳</span>
              <small>
                LEARN BY
                <br />
                BUILDING
              </small>
            </div>
          </section>
          <div className={styles.stats}>
            <div>
              <b>06</b>
              <span>学习阶段</span>
            </div>
            <div>
              <b>47</b>
              <span>学习主题</span>
            </div>
            <div>
              <b>5–8 h</b>
              <span>建议每周投入</span>
            </div>
          </div>
          <section className={styles.section}>
            <div className={styles.heading}>
              <div>
                <span className={styles.eyebrow}>THE CURRICULUM</span>
                <h2>你的学习路线</h2>
              </div>
              <p>先理解，再动手。已有能力直接在项目中探索，新的能力逐步加入织流。</p>
            </div>
            <div className={styles.grid}>
              {stages.map(([number, title, desc, lessons]) => (
                <article className={styles.card} key={number}>
                  <div className={styles.cardTop}>
                    <span>{number} / STAGE</span>
                    <span>可学习</span>
                  </div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                  <ol>
                    {lessons.map((lesson, index) => (
                      <li key={lesson}>
                        <a
                          href="#lesson"
                          onClick={() => {
                            setSelected([Number(number) - 1, index])
                            setShow(false)
                            setAnswer('')
                          }}
                        >
                          {lesson} ↗
                        </a>
                      </li>
                    ))}
                  </ol>
                </article>
              ))}
            </div>
          </section>
          <section className={styles.lesson} id="lesson">
            {selected && !(selected[0] === 0 && selected[1] === 0) ? (
              <>
                <div className={styles.lessonHeader}>
                  <span className={styles.eyebrow}>
                    STAGE {stages[selected[0]][0]} / LESSON{' '}
                    {String(selected[1] + 1).padStart(2, '0')}
                  </span>
                  <h2>{stages[selected[0]][3][selected[1]]}</h2>
                  <p>{stages[selected[0]][2]}</p>
                </div>
                <div className={styles.lessonBody}>
                  <div>
                    <h3>学习与实践</h3>
                    <p>{lessons[selected[0]][selected[1]][0]}</p>
                    <h3>动手任务</h3>
                    <p>{lessons[selected[0]][selected[1]][1]}</p>
                    <label htmlFor="chapter-reflection">记录你的观察</label>
                    <textarea
                      id="chapter-reflection"
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      rows={5}
                      placeholder="记录操作过程、结果和你的理解……"
                    />
                    <p className={styles.muted}>
                      记录保存在当前页面，刷新后清空。使用真实模型时可能产生费用。
                    </p>
                  </div>
                  <aside className={styles.related}>
                    <span className={styles.eyebrow}>CONTINUE LEARNING</span>
                    <h3>结合织流实践</h3>
                    <p>
                      先阅读现有实现，再判断是否需要扩展。部分主题是学习任务，不代表平台已经实现对应功能。
                    </p>
                    <a href="/development#architecture">查看项目架构 →</a>
                    <a href="/development/phase-3">查看运行链路 →</a>
                    <a href="/development/phase-6">查看知识库 →</a>
                  </aside>
                </div>
              </>
            ) : (
              <>
                <div className={styles.lessonHeader}>
                  <span className={styles.eyebrow}>STAGE 01 / LESSON 01</span>
                  <h2>认识大模型应用</h2>
                  <p>从一个具体问题出发，看清 AI 应用里各部分如何协作。</p>
                </div>
                <div className={styles.lessonBody}>
                  <div>
                    <h3>一个回答是怎么产生的？</h3>
                    <p>
                      当你在应用中输入问题，前端将请求发送给服务端。服务端组合任务要求和必要的上下文，再交给模型生成回答。应用还可以先检索知识库，或调用工具获取额外信息。
                    </p>
                    <div className={styles.flow}>
                      <span>用户问题</span>
                      <b>→</b>
                      <span>应用与上下文</span>
                      <b>→</b>
                      <span>模型生成</span>
                      <b>→</b>
                      <span>回答</span>
                    </div>
                    <p>
                      模型生成的是基于上下文的结果，可能出错。知识库和工具能提供信息，但结果仍需要验证。
                    </p>
                    <h3>动手想一想</h3>
                    <p>
                      假设你要做一个公司制度问答助手。为了回答“今年的报销标准是什么”，它需要哪些信息？模型的回答为什么需要核对？
                    </p>
                    <label htmlFor="reflection">写下你的想法</label>
                    <textarea
                      id="reflection"
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="例如：需要公司的最新报销制度……"
                      rows={4}
                    />
                    <button type="button" onClick={() => setShow(!show)}>
                      {show ? '收起参考思路' : '查看参考思路'}
                    </button>
                    {show && (
                      <div className={styles.note}>
                        可以从最新制度文档中检索相关内容，把片段和问题一起交给模型，并展示来源供用户核对。制度可能更新，模型也可能误读资料，因此不能只看回答本身。
                      </div>
                    )}
                    <p className={styles.muted}>
                      想法只保存在当前页面，刷新后会清空。练习代码与运行方法见{' '}
                      <code>exercises/01-model-basics/README.md</code>。
                    </p>
                  </div>
                  <aside className={styles.related}>
                    <span className={styles.eyebrow}>IN THIS PROJECT</span>
                    <h3>在织流中寻找</h3>
                    <p>对照架构图，找到页面、API、Worker、模型和知识库的位置。</p>
                    <a href="/development#architecture">阅读项目架构 →</a>
                    <a href="/development/phase-3">查看执行链路 →</a>
                    <a href="/development/phase-6">了解知识库 →</a>
                  </aside>
                </div>
              </>
            )}
          </section>
          <footer className={styles.footer}>织流 AI · 一次练习，一点进步</footer>
        </div>
      </div>
    </main>
  )
}
