import { useManageTitle, useT } from "~/hooks"
import { TypeTasks } from "~/pages/manage/tasks/Tasks"
import {
  getSeedGenerateNameAnalyzer,
  getSeedSaveNameAnalyzer,
} from "~/pages/manage/tasks/helper"
import { TaskPage } from "./taskUi"

/**
 * 种子任务：生成哈希（异步任务）与秒传 / 中转保存（同步请求，仅展示进度）。
 * 进度与阶段文案（正在计算哈希 2/5 ...）由后端任务实时上报。
 */
const Seed = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.seed_tasks")
  return (
    <TaskPage>
      <TypeTasks
        type="seed_generate"
        label={t("tasks.short_seed_generate")}
        nameAnalyzer={getSeedGenerateNameAnalyzer()}
      />
      <TypeTasks
        type="seed_save"
        label={t("tasks.short_seed_save")}
        nameAnalyzer={getSeedSaveNameAnalyzer()}
      />
    </TaskPage>
  )
}

export default Seed
