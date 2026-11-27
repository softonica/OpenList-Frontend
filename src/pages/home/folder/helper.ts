import { Checkbox, hope } from "@hope-ui/solid"
import { createEffect, onCleanup } from "solid-js"
import { useContextMenu } from "solid-contextmenu"
import SelectionArea from "@viselect/vanilla"
import {
  checkboxOpen,
  haveSelected,
  local,
  objStore,
  oneChecked,
  selectAll,
  selectedObjs,
  selectIndex,
} from "~/store"
import { isMobile } from "~/utils/compatibility"
import {
  attachDragResetListeners,
  beginDrag,
  endDrag,
  isDragActive,
  isDragClick,
  resetDrag,
} from "~/utils/drag-selection-state"
import { StoreObj } from "~/types"

let selectedCache: StoreObj[] | null = null

export function useSelectWithMouse() {
  const isMouseSupported = () => !isMobile && checkboxOpen()
  const openWithDoubleClick = () =>
    isMouseSupported() && local["open_item_on_checkbox"] === "dblclick"
  const toggleWithClick = () =>
    isMouseSupported() &&
    local["open_item_on_checkbox"] === "disable_while_checked" &&
    haveSelected()

  const saveSelectionCache = () => {
    resetDrag()
    selectedCache = selectedObjs()
  }

  const restoreSelectionCache = () => {
    if (selectedCache === null) return false
    for (let i = 0; i < objStore.objs.length; ++i) {
      selectIndex(i, selectedCache.indexOf(objStore.objs[i]) >= 0)
    }
    return true
  }

  // True when the current interaction is a drag selection, so the following
  // click must not open the item. Reset on the next mousedown (saveSelectionCache).
  // This deliberately does not depend on selectedCache: a null cache must never
  // swallow normal clicks.
  const isDragSelection = (e?: MouseEvent) => isDragClick(e)

  const clearSelectionCache = () => {
    selectedCache = null
  }

  const registerSelectContainer = (
    el?: HTMLElement | (() => HTMLElement | undefined),
  ) => {
    createEffect(() => {
      const container = typeof el === "function" ? el() : el
      if (!isMouseSupported()) {
        const area = container ?? document.querySelector(".viselect-container")
        area?.addEventListener("mousedown", saveSelectionCache)
        const cleanupResetListeners = attachDragResetListeners(
          document,
          window,
          {
            onEnd: () => endDrag(),
            onCancel: () => endDrag(),
          },
        )
        onCleanup(() => {
          area?.removeEventListener("mousedown", saveSelectionCache)
          cleanupResetListeners()
          resetDrag()
        })
        return
      }
      const areas = container ? [container] : [".viselect-container"]
      const selection = new SelectionArea({
        selectionAreaClass: "viselect-selection-area",
        startAreas: areas,
        boundaries: areas,
        selectables: [".viselect-item"],
      })
      selection.on("beforestart", () => {
        saveSelectionCache()
        selection.clearSelection(true, true)
        selection.select(".viselect-item.selected", true)
      })
      selection.on("start", ({ event }) => {
        const ev = event as MouseEvent
        if (ev.type === "mousemove") {
          beginDrag()
          clearSelectionCache()
        }
        if (!ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
          selectAll(false)
          selection.clearSelection(true)
        }
      })
      selection.on(
        "move",
        ({
          store: {
            changed: { added, removed },
          },
        }) => {
          for (const el of added) {
            selectIndex(Number(el.getAttribute("data-index")), true)
          }
          for (const el of removed) {
            selectIndex(Number(el.getAttribute("data-index")), false)
          }
        },
      )
      selection.on("stop", () => {
        endDrag()
      })
      const cleanupResetListeners = attachDragResetListeners(document, window, {
        // Capture-phase end: remember whether a drag was active before ending
        // it. An interrupted drag cancels the selection area, while a plain
        // click (never a drag) must leave the selection untouched. Capture
        // listeners still fire when an inner element stops propagation.
        onEnd: () => {
          const wasActive = isDragActive()
          endDrag()
          if (wasActive) selection.cancel()
        },
        onCancel: () => selection.cancel(),
      })
      onCleanup(() => {
        cleanupResetListeners()
        selection.cancel()
        selection.destroy()
        resetDrag()
      })
    })
  }

  const { show } = useContextMenu({ id: 1 })

  const captureContentMenu = (e: MouseEvent) => {
    e.preventDefault()

    if (haveSelected() && !oneChecked()) {
      const $target = e.target as Element
      const $selectedItem = $target.closest(".viselect-item")
      const index = Number($selectedItem?.getAttribute("data-index"))

      const isClickOnContainer = Number.isNaN(index)
      const isClickOnSelectedItems = () => !!objStore.objs[index].selected
      if (isClickOnContainer || !isClickOnSelectedItems()) return

      e.stopPropagation()
      show(e, { props: objStore.obj })
    }
  }

  return {
    isMouseSupported,
    openWithDoubleClick,
    toggleWithClick,
    restoreSelectionCache,
    isDragSelection,
    registerSelectContainer,
    captureContentMenu,
  }
}

export const ItemCheckbox = hope(Checkbox, {
  baseStyle: {
    // expand the range of click
    _before: {
      content: "",
      pos: "absolute",
      top: -10,
      right: -2,
      bottom: -10,
      left: -10,
    },
  },
})
