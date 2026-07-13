import type { SVGProps } from "react";
import type { IconFunction, IconWeight } from "reicon";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Building,
  Camera,
  Check,
  CheckCircle,
  ChevronDown,
  ChevronExpandY,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  CreditCard,
  Desktop,
  Download,
  Envelope,
  Eye,
  FileContent,
  FilePdf,
  FilePlus,
  FileText,
  Floppy,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderRemove,
  FolderUp,
  Gallery,
  GalleryAdd,
  Gift,
  InfoCircle,
  Language,
  Loader,
  Logout,
  Message,
  MessageCircle2,
  MessageDots,
  MessageNotif2,
  Minus,
  Moon,
  MoreH,
  Pen,
  Plus,
  RotateRight2,
  Search,
  Send,
  Settings,
  Share,
  ShieldCheck,
  ShieldLock,
  Sidebar,
  SliderHorizontal2,
  Sparkles,
  Star,
  Sun,
  Trash,
  Upload,
  User,
  UserAdd,
  X,
} from "reicon";

type ReiconProps = Omit<SVGProps<SVGSVGElement>, "color"> & {
  color?: string;
  size?: number | string;
  weight?: IconWeight;
};

function iconPath(
  icon: IconFunction,
  weight: IconWeight,
  strokeWidth?: number | string,
) {
  const key = weight === "Filled" ? "F" : "O";
  let html = icon.iconData[key] ?? icon.iconData.O ?? icon.iconData.F ?? "";

  if (strokeWidth != null) {
    html = html.replace(
      /stroke-width="[^"]*"/g,
      `stroke-width="${strokeWidth}"`,
    );
  }

  return { __html: html };
}

function createReiconComponent(
  icon: IconFunction,
  defaultWeight: IconWeight = "Outline",
) {
  function ReiconComponent({
    className,
    color = "currentColor",
    size = 24,
    weight = defaultWeight,
    strokeWidth,
    style,
    ...props
  }: ReiconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className ? `reicon ${className}` : "reicon"}
        style={{ color, ...style }}
        // Reicon ships static package-owned SVG path markup; this adapter only injects that trusted icon data.
        // biome-ignore lint/security/noDangerouslySetInnerHtml: required to bridge Reicon SVG strings into React components.
        dangerouslySetInnerHTML={iconPath(icon, weight, strokeWidth)}
        {...props}
      />
    );
  }

  ReiconComponent.displayName = `Icon${icon.displayName}`;

  return ReiconComponent;
}

export const IconAdjustmentsHorizontal =
  createReiconComponent(SliderHorizontal2);
export const IconAlertOctagon = createReiconComponent(AlertTriangle);
export const IconAlertTriangle = createReiconComponent(AlertTriangle);
export const IconArrowDown = createReiconComponent(ArrowDown);
export const IconArrowLeft = createReiconComponent(ArrowLeft);
export const IconArrowRight = createReiconComponent(ArrowRight);
export const IconBuildingCommunity = createReiconComponent(Building);
export const IconCamera = createReiconComponent(Camera);
export const IconCheck = createReiconComponent(Check);
export const IconChevronDown = createReiconComponent(ChevronDown);
export const IconChevronLeft = createReiconComponent(ChevronLeft);
export const IconChevronRight = createReiconComponent(ChevronRight);
export const IconChevronUp = createReiconComponent(ChevronUp);
export const IconCircleCheck = createReiconComponent(CheckCircle);
export const IconCopy = createReiconComponent(Copy);
export const IconCreditCard = createReiconComponent(CreditCard);
export const IconDeviceDesktop = createReiconComponent(Desktop);
export const IconDeviceFloppy = createReiconComponent(Floppy);
export const IconDots = createReiconComponent(MoreH, "Filled");
export const IconDotsVertical = createReiconComponent(MoreH, "Filled");
export const IconMoreHFilled = createReiconComponent(MoreH, "Filled");
export const IconDownload = createReiconComponent(Download);
export const IconEye = createReiconComponent(Eye);
export const IconFileDescription = createReiconComponent(FileText);
export const IconFileDescriptionFilled = createReiconComponent(
  FileText,
  "Filled",
);
export const IconFileContent = createReiconComponent(FileContent);
export const IconFilePlus = createReiconComponent(FilePlus);
export const IconFileText = createReiconComponent(FileText);
export const IconFileTypePdf = createReiconComponent(FilePdf);
export const IconFolder = createReiconComponent(Folder);
export const IconFolderFilled = createReiconComponent(Folder, "Filled");
export const IconFolderOpenFilled = createReiconComponent(FolderOpen, "Filled");
export const IconFolderPlus = createReiconComponent(FolderPlus);
export const IconFolderPlusFilled = createReiconComponent(FolderPlus, "Filled");
export const IconFolderRemove = createReiconComponent(FolderRemove);
export const IconFolderUp = createReiconComponent(FolderUp);
export const IconFolderUpFilled = createReiconComponent(FolderUp, "Filled");
export const IconGift = createReiconComponent(Gift);
export const IconInfoCircle = createReiconComponent(InfoCircle);
export const IconLanguage = createReiconComponent(Language);
export const IconLayoutSidebar = createReiconComponent(Sidebar);
export const IconLoader = createReiconComponent(Loader);
export const IconLogout = createReiconComponent(Logout);
export const IconMail = createReiconComponent(Envelope);
export const IconMessageCircle = createReiconComponent(MessageCircle2);
export const IconMessageCircleCog = createReiconComponent(MessageDots);
export const IconMessageCircleFilled = createReiconComponent(Message, "Filled");
export const IconMessageReport = createReiconComponent(MessageNotif2);
export const IconMinus = createReiconComponent(Minus);
export const IconMoon = createReiconComponent(Moon);
export const IconPencil = createReiconComponent(Pen);
export const IconPhoto = createReiconComponent(Gallery);
export const IconPhotoUp = createReiconComponent(GalleryAdd);
export const IconPlus = createReiconComponent(Plus);
export const IconRotateClockwise = createReiconComponent(RotateRight2);
export const IconSearch = createReiconComponent(Search);
export const IconSearchFilled = createReiconComponent(Search, "Filled");
export const IconSelector = createReiconComponent(ChevronExpandY);
export const IconSend = createReiconComponent(Send);
export const IconSettings = createReiconComponent(Settings);
export const IconShare = createReiconComponent(Share);
export const IconShieldCheck = createReiconComponent(ShieldCheck);
export const IconShieldLock = createReiconComponent(ShieldLock);
export const IconSparkles = createReiconComponent(Sparkles);
export const IconStar = createReiconComponent(Star);
export const IconStarFilled = createReiconComponent(Star, "Filled");
export const IconSun = createReiconComponent(Sun);
export const IconTrash = createReiconComponent(Trash);
export const IconUpload = createReiconComponent(Upload);
export const IconUser = createReiconComponent(User);
export const IconUserPlus = createReiconComponent(UserAdd);
export const IconX = createReiconComponent(X);
