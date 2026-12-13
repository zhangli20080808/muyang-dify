import records from '../../../../generated/development.json'
import { RecordArticle } from '../../reader/record-article'
import styles from '../../reader/article.module.css'

export default function Page() {
  return (
    <main className={styles.standalone}>
      <header className={styles.recordHeader}>
        <div className={styles.kicker}>
          <span />
          第三期 · 历史方案
        </div>
        <h1>工作流执行方案草案</h1>
        <p>实施前的方案记录，实际交付与验证以第三期开发记录为准。</p>
        <div className={styles.actions}>
          <a href="/development/phase-3">查看第三期开发记录 →</a>
        </div>
      </header>
      <RecordArticle markdown={records.phase3Plan} />
    </main>
  )
}
