import { useManageTitle, useT } from "~/hooks"
import { TypeTasks } from "~/pages/manage/tasks/Tasks"
import {
  getDecompressNameAnalyzer,
  getDecompressUploadNameAnalyzer,
} from "~/pages/manage/tasks/helper"
import { TaskPage } from "./taskUi"

const Decompress = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.decompress")
  return (
    <TaskPage>
      <TypeTasks
        type="decompress"
        canRetry
        label={t("tasks.short_decompress")}
        nameAnalyzer={getDecompressNameAnalyzer()}
      />
      <TypeTasks
        type="decompress_upload"
        canRetry
        label={t("tasks.short_decompress_upload")}
        nameAnalyzer={getDecompressUploadNameAnalyzer()}
      />
    </TaskPage>
  )
}

export default Decompress
