import { SideMenuItemProps } from "./SideMenu"
import {
  BsGearFill,
  BsPaletteFill,
  BsCameraFill,
  BsWindow,
  BsPersonCircle,
  BsPersonBadgeFill,
  BsJoystick,
  BsMedium,
  BsFingerprint,
  BsFront,
  BsCloudUploadFill,
  BsSearch,
  BsBucket,
  BsHddNetwork,
  BsArrowLeftRight,
  BsGraphUp,
  BsHddStack,
  BsFilm,
  BsSoundwave,
  BsListTask,
} from "solid-icons/bs"
import { FiLogIn } from "solid-icons/fi"
import { SiMetabase } from "solid-icons/si"
import { CgDatabase, CgShare } from "solid-icons/cg"
import { OcWorkflow2 } from "solid-icons/oc"
import { IoCopy, IoMove, IoHome, IoMagnetOutline } from "solid-icons/io"
import { Component, lazy } from "solid-js"
import { Group, UserRole } from "~/types"
import { getSettingBool } from "~/store"
import {
  FaSolidBook,
  FaSolidDatabase,
  FaSolidPuzzlePiece,
} from "solid-icons/fa"
import { TbArchive, TbHash, TbSeeding } from "solid-icons/tb"

export type SideMenuItem = SideMenuItemProps & {
  component?: Component
  children?: SideMenuItem[]
}

const CommonSettings = lazy(() => import("./settings/Common"))

export const side_menu_items: SideMenuItem[] = [
  {
    title: "manage.sidemenu.profile",
    icon: BsFingerprint,
    to: "/@manage",
    role: UserRole.GUEST,
    component: lazy(() => import("./users/Profile")),
  },
  {
    title: "manage.sidemenu.settings",
    icon: BsGearFill,
    to: "/@manage/settings",
    children: [
      {
        title: "manage.sidemenu.site",
        icon: BsWindow,
        to: "/@manage/settings/site",
        component: () => <CommonSettings group={Group.SITE} />,
      },
      {
        title: "manage.sidemenu.style",
        icon: BsPaletteFill,
        to: "/@manage/settings/style",
        component: () => <CommonSettings group={Group.STYLE} />,
      },
      {
        title: "manage.sidemenu.preview",
        icon: BsCameraFill,
        to: "/@manage/settings/preview",
        component: () => <CommonSettings group={Group.PREVIEW} />,
      },
      {
        title: "manage.sidemenu.global",
        icon: BsJoystick,
        to: "/@manage/settings/global",
        component: () => <CommonSettings group={Group.GLOBAL} />,
      },
      {
        title: "manage.sidemenu.seed",
        icon: TbSeeding,
        to: "/@manage/settings/seed",
        component: lazy(() => import("./settings/Seed")),
      },
      {
        title: "manage.sidemenu.sso",
        icon: FiLogIn,
        to: "/@manage/settings/sso",
        component: () => <CommonSettings group={Group.SSO} />,
      },
      {
        title: "manage.sidemenu.ldap",
        icon: FiLogIn,
        to: "/@manage/settings/ldap",
        component: () => <CommonSettings group={Group.LDAP} />,
      },
      {
        title: "manage.sidemenu.s3",
        icon: BsBucket,
        to: "/@manage/settings/s3",
        backend: ["go"],
        component: lazy(() => import("./settings/S3")),
      },
      {
        title: "manage.sidemenu.ftp",
        icon: BsHddNetwork,
        to: "/@manage/settings/ftp",
        component: () => <CommonSettings group={Group.FTP} />,
      },
      {
        title: "manage.sidemenu.traffic",
        icon: BsArrowLeftRight,
        to: "/@manage/settings/traffic",
        component: () => <CommonSettings group={Group.TRAFFIC} />,
      },
      {
        title: "manage.sidemenu.transcode",
        icon: BsCameraFill,
        to: "/@manage/settings/transcode",
        component: () => <CommonSettings group={Group.TRANSCODE} />,
      },
      {
        title: "manage.sidemenu.encode",
        icon: BsCameraFill,
        to: "/@manage/settings/encode",
        component: () => <CommonSettings group={Group.ENCODE} />,
      },
      {
        title: "manage.sidemenu.other",
        icon: BsMedium,
        to: "/@manage/settings/other",
        component: lazy(() => import("./settings/Other")),
      },
    ],
  },
  {
    title: "manage.sidemenu.tasks",
    icon: OcWorkflow2,
    to: "/@manage/tasks",
    role: UserRole.GENERAL,
    backend: ["go"],
    children: [
      {
        title: "manage.sidemenu.offline_download",
        icon: IoMagnetOutline,
        to: "/@manage/tasks/offline_download",
        role: UserRole.GENERAL,
        component: lazy(() => import("./tasks/offline_download")),
      },
      {
        title: "manage.sidemenu.encode_jobs",
        icon: BsHddStack,
        to: "/@manage/tasks/encode",
        role: UserRole.GENERAL,
        when: () => getSettingBool("encode_enabled"),
        component: lazy(() => import("./tasks/Encode")),
      },
      {
        title: "manage.sidemenu.muxer_tasks",
        icon: BsListTask,
        to: "/@manage/tasks/muxer-tasks",
        role: UserRole.ADMIN,
        backend: ["go"],
        when: () => getSettingBool("media_tools_enabled"),
        component: lazy(() => import("./tasks/MuxerTasks")),
      },
      {
        title: "manage.sidemenu.demuxer_tasks",
        icon: BsListTask,
        to: "/@manage/tasks/demuxer-tasks",
        role: UserRole.ADMIN,
        backend: ["go"],
        when: () => getSettingBool("media_tools_enabled"),
        component: lazy(() => import("./tasks/DemuxerTasks")),
      },
      // {
      //   title: "manage.sidemenu.aria2",
      //   icon: BsCloudArrowDownFill,
      //   to: "/@manage/tasks/aria2",
      //   component: lazy(() => import("./tasks/Aria2")),
      // },
      // {
      //   title: "manage.sidemenu.qbit",
      //   icon: FaBrandsQuinscape,
      //   to: "/@manage/tasks/qbit",
      //   component: lazy(() => import("./tasks/Qbit")),
      // },
      {
        title: "manage.sidemenu.upload",
        icon: BsCloudUploadFill,
        to: "/@manage/tasks/upload",
        role: UserRole.GENERAL,
        component: lazy(() => import("./tasks/Upload")),
      },
      {
        title: "manage.sidemenu.copy",
        icon: IoCopy,
        to: "/@manage/tasks/copy",
        role: UserRole.GENERAL,
        component: lazy(() => import("./tasks/Copy")),
      },
      {
        title: "manage.sidemenu.move",
        icon: IoMove,
        to: "/@manage/tasks/move",
        role: UserRole.GENERAL,
        component: lazy(() => import("./tasks/Move")),
      },
      {
        title: "manage.sidemenu.decompress",
        icon: TbArchive,
        to: "/@manage/tasks/decompress",
        role: UserRole.GENERAL,
        component: lazy(() => import("./tasks/Decompress")),
      },
      {
        title: "manage.sidemenu.seed_tasks",
        icon: TbHash,
        to: "/@manage/tasks/seed",
        role: UserRole.GENERAL,
        component: lazy(() => import("./tasks/Seed")),
      },
    ],
  },
  {
    title: "manage.sidemenu.encode_batch",
    icon: IoCopy,
    to: "/@manage/tasks/encode-batch",
    role: UserRole.GENERAL,
    backend: ["go"],
    when: () => getSettingBool("encode_enabled"),
    component: lazy(() => import("./tasks/EncodeBatch")),
  },
  {
    title: "manage.sidemenu.muxer",
    icon: BsFilm,
    to: "/@manage/tasks/muxer",
    role: UserRole.ADMIN,
    backend: ["go"],
    when: () => getSettingBool("media_tools_enabled"),
    component: lazy(() => import("./tasks/Muxer")),
  },
  {
    title: "manage.sidemenu.demuxer",
    icon: BsSoundwave,
    to: "/@manage/tasks/demuxer",
    role: UserRole.ADMIN,
    backend: ["go"],
    when: () => getSettingBool("media_tools_enabled"),
    component: lazy(() => import("./tasks/Demuxer")),
  },
  {
    title: "manage.sidemenu.users",
    icon: BsPersonCircle,
    to: "/@manage/users",
    component: lazy(() => import("./users/Users")),
  },
  {
    title: "manage.sidemenu.roles",
    icon: BsPersonBadgeFill,
    to: "/@manage/roles",
    component: lazy(() => import("./roles/Roles")),
  },
  {
    title: "manage.sidemenu.storages",
    icon: CgDatabase,
    to: "/@manage/storages",
    component: lazy(() => import("./storages/Storages")),
  },
  {
    title: "manage.sidemenu.plugins",
    icon: FaSolidPuzzlePiece,
    to: "/@manage/plugins",
    backend: ["ts-worker"],
    component: lazy(() => import("./plugins")),
  },
  {
    title: "manage.sidemenu.stats",
    icon: BsGraphUp,
    to: "/@manage/stats",
    component: lazy(() => import("./stats/Stats")),
  },
  {
    title: "manage.sidemenu.statistic",
    icon: BsHddStack,
    to: "/@manage/statistic",
    role: UserRole.GENERAL,
    component: lazy(() => import("./statistic/Statistic")),
  },
  {
    title: "manage.sidemenu.shares",
    icon: CgShare,
    to: "/@manage/shares",
    role: UserRole.GENERAL,
    component: lazy(() => import("./shares/Shares")),
  },
  {
    title: "manage.sidemenu.metas",
    icon: SiMetabase,
    to: "/@manage/metas",
    component: lazy(() => import("./metas/Metas")),
  },
  {
    title: "manage.sidemenu.indexes",
    icon: BsSearch,
    to: "/@manage/indexes",
    component: lazy(() => import("./indexes/index_page")),
  },
  {
    title: "manage.sidemenu.backup-restore",
    to: "/@manage/backup-restore",
    icon: FaSolidDatabase,
    component: lazy(() => import("./backup-restore")),
  },
  {
    title: "manage.sidemenu.media",
    icon: BsCameraFill,
    to: "/@manage/media",
    children: [
      {
        title: "manage.sidemenu.media_settings",
        icon: BsGearFill,
        to: "/@manage/media/settings",
        component: lazy(() => import("./media/MediaSettingsPage")),
      },
      {
        title: "manage.sidemenu.media_scrape",
        icon: BsGearFill,
        to: "/@manage/media/scrape",
        component: lazy(() => import("./media/MediaScrapePage")),
      },
      {
        title: "manage.sidemenu.media_strm",
        icon: BsGearFill,
        to: "/@manage/media/strm",
        component: lazy(() => import("./media/MediaStrmPage")),
      },
      {
        title: "manage.sidemenu.media_transcode",
        icon: BsGearFill,
        to: "/@manage/media/transcode",
        component: () => <CommonSettings group={Group.TRANSCODE} />,
      },
      {
        title: "manage.sidemenu.media_video",
        icon: BsCameraFill,
        to: "/@manage/media/video",
        component: lazy(() =>
          import("./media/MediaManage").then((m) => ({
            default: m.VideoManage,
          })),
        ),
      },
      {
        title: "manage.sidemenu.media_music",
        icon: BsCameraFill,
        to: "/@manage/media/music",
        component: lazy(() =>
          import("./media/MediaManage").then((m) => ({
            default: m.MusicManage,
          })),
        ),
      },
      {
        title: "manage.sidemenu.media_image",
        icon: BsCameraFill,
        to: "/@manage/media/image",
        component: lazy(() =>
          import("./media/MediaManage").then((m) => ({
            default: m.ImageManage,
          })),
        ),
      },
      {
        title: "manage.sidemenu.media_book",
        icon: BsCameraFill,
        to: "/@manage/media/book",
        component: lazy(() =>
          import("./media/MediaManage").then((m) => ({
            default: m.BookManage,
          })),
        ),
      },
    ],
  },
  {
    title: "manage.sidemenu.about",
    icon: BsFront,
    to: "/@manage/about",
    role: UserRole.GUEST,
    component: lazy(() => import("./About")),
  },
  {
    title: "manage.sidemenu.docs",
    icon: FaSolidBook,
    to: "https://www.gofile.my.id/",
    role: UserRole.GUEST,
    external: true,
  },
  {
    title: "manage.sidemenu.home",
    icon: IoHome,
    to: "/",
    role: UserRole.GUEST,
    refresh: true,
  },
]
