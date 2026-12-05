import {
  Button,
  HStack,
  IconButton,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  VStack,
  createDisclosure,
} from "@hope-ui/solid"
import { TbFolder } from "solid-icons/tb"
import { createSignal } from "solid-js"
import { useT } from "~/hooks"
import { EnhancedFolderTree } from "./EnhancedFolderTree"

export interface FolderPickerProps {
  value: string
  onChange: (value: string) => void
  id?: string
  placeholder?: string
  readOnly?: boolean
  disabled?: boolean
}

export const FolderPicker = (props: FolderPickerProps) => {
  const t = useT()
  const { isOpen, onOpen, onClose } = createDisclosure()
  const [selected, setSelected] = createSignal(props.value || "/")

  const open = () => {
    setSelected(props.value || "/")
    onOpen()
  }

  const confirm = () => {
    props.onChange(selected() || "/")
    onClose()
  }

  return (
    <VStack w="$full" spacing="$2" alignItems="stretch">
      <HStack w="$full" spacing="$2">
        <Input
          id={props.id}
          value={props.value}
          readOnly={props.readOnly}
          disabled={props.disabled}
          placeholder={props.placeholder || t("global.choose_or_input_path")}
          onInput={(e) => props.onChange(e.currentTarget.value)}
        />
        <IconButton
          colorScheme="accent"
          aria-label={t("global.choose_folder")}
          icon={<TbFolder />}
          onClick={open}
          disabled={props.disabled || props.readOnly}
        />
      </HStack>

      <Modal size="xl" opened={isOpen()} onClose={onClose}>
        <ModalOverlay />
        <ModalContent>
          <ModalCloseButton />
          <ModalHeader>{t("global.choose_folder")}</ModalHeader>
          <ModalBody>
            <VStack w="$full" alignItems="start" spacing="$2">
              <HStack spacing="$1" flexWrap="wrap">
                <Text fontSize="$sm" color="$neutral11">
                  {t("global.choose_folder")}:
                </Text>
                <Text
                  fontSize="$sm"
                  fontFamily="$mono"
                  css={{ wordBreak: "break-all" }}
                >
                  {selected()}
                </Text>
              </HStack>
              <EnhancedFolderTree
                autoOpen
                showHiddenFolder
                onChange={setSelected}
              />
            </VStack>
          </ModalBody>
          <ModalFooter display="flex" gap="$2">
            <Button onClick={onClose} colorScheme="neutral">
              {t("global.cancel")}
            </Button>
            <Button onClick={confirm} colorScheme="primary">
              {t("global.choose")}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </VStack>
  )
}
