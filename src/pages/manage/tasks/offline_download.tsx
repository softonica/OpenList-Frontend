import { useManageTitle, useT } from "~/hooks"
import { TypeTasks } from "./Tasks"
import {
  getOfflineDownloadNameAnalyzer,
  getOfflineDownloadTransferNameAnalyzer,
} from "./helper"
import { TaskPage } from "./taskUi"

const OfflineDownload = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.offline_download")
  return (
    <TaskPage>
      <TypeTasks
        type="offline_download"
        canRetry
        label={t("tasks.short_offline_download")}
        nameAnalyzer={getOfflineDownloadNameAnalyzer()}
      />
      <TypeTasks
        type="offline_download_transfer"
        canRetry
        label={t("tasks.short_offline_download_transfer")}
        nameAnalyzer={getOfflineDownloadTransferNameAnalyzer()}
      />
    </TaskPage>
  )
}

export default OfflineDownload
