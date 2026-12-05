import { Markdown } from "~/components"
import { useRouter, useTitle } from "~/hooks"
import { getSetting } from "~/store"
import { notify } from "~/utils"
import { Show } from "solid-js"
import { Body } from "./Body"
import { Footer } from "./Footer"
import { Header } from "./header/Header"
import { Toolbar } from "./toolbar/Toolbar"

const Index = () => {
  useTitle(getSetting("site_title"))
  const { isShare } = useRouter()
  const announcement = getSetting("announcement")
  if (announcement) {
    notify.render(<Markdown children={announcement} />)
  }
  return (
    <>
      <Header />
      <Toolbar />
      <Body />
      <Show when={!isShare()}>
        <Footer />
      </Show>
    </>
  )
}

export default Index
