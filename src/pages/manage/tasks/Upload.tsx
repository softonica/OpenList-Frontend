import { useManageTitle, useT } from "~/hooks"
import { TypeTasks } from "./Tasks"
import { getPath } from "./helper"
import { TaskPage } from "./taskUi"

const Upload = () => {
  const t = useT()
  useManageTitle("manage.sidemenu.upload")
  return (
    <TaskPage>
      <TypeTasks
        type="upload"
        nameAnalyzer={{
          regex: /^upload (.+) to \[(.+)]\((.+)\)$/,
          title: (matches) => matches[1],
          attrs: {
            [t(`tasks.attr.upload.path`)]: (matches) =>
              getPath(matches[2], matches[3]),
          },
        }}
      />
    </TaskPage>
  )
}

export default Upload
