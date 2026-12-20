export { default as Alert } from './Alert.vue'
export { default as AppTooltip } from './AppTooltip.vue'
export { default as Badge } from './Badge.vue'
export { default as Button } from './Button.vue'
export { default as Card } from './Card.vue'
export { default as CardGridSkeleton } from './CardGridSkeleton.vue'
export { default as CardThumbnail } from './CardThumbnail.vue'
export { default as CountTo } from './CountTo.vue'
export { default as DetailPageLayout } from './DetailPageLayout.vue'
export { default as DetailSection } from './DetailSection.vue'
export { default as EmptyState } from './EmptyState.vue'
export { default as EntityLink } from './EntityLink.vue'
export type EntityLinkKind =
  | 'dataset'
  | 'model'
  | 'benchmark'
  | 'competition'
  | 'notebook'
  | 'course'
  | 'team'
  | 'researcher'
export interface EntityLinkOwner {
  id?: string
  display_name?: string
  avatar?: string | null
}
export interface EntityLinkRef {
  id?: number | string
  slug?: string
  title?: string
  name?: string
  display_name?: string
  kind?: string
  owner?: EntityLinkOwner | null
}
export { default as FilterChips } from './FilterChips.vue'
export { default as FilterFab } from './FilterFab.vue'
export { default as HexBadge } from './HexBadge.vue'
export type HexBadgeVariant = 'amber' | 'rose' | 'emerald' | 'indigo' | 'siam' | 'bronze' | 'locked'
export type HexBadgeIcon = 'trophy' | 'medal' | 'dataset' | 'model' | 'notebook' | 'course' | 'qubit' | 'benchmark' | 'team' | 'star'
export type HexBadgeSize = 'xs' | 'sm' | 'md' | 'lg'
export { default as Input } from './Input.vue'
export { default as KpiCard } from './KpiCard.vue'
export { default as ListingCard } from './ListingCard.vue'
export { default as MarkdownRenderer } from './MarkdownRenderer.vue'
export { default as Modal } from './Modal.vue'
export { default as PageHeader } from './PageHeader.vue'
export { default as PageHeroBanner } from './PageHeroBanner.vue'
export { default as PageShell } from './PageShell.vue'
export { default as RelatedList } from './RelatedList.vue'
export interface RelatedListItem {
  id?: string | number
  kind?: EntityLinkKind
  entity?: EntityLinkRef | null
  refItem?: EntityLinkRef | null
  label?: string
  meta?: string
}
export { default as SearchInput } from './SearchInput.vue'
export { default as SectionHeader } from './SectionHeader.vue'
export { default as SegmentedToggle } from './SegmentedToggle.vue'
export { default as SidebarItem } from './SidebarItem.vue'
export { default as Skeleton } from './Skeleton.vue'
export { default as SlideOverDrawer } from './SlideOverDrawer.vue'
export { default as Sparkline } from './Sparkline.vue'
export { default as StatItem } from './StatItem.vue'
export { default as TableOfContents } from './TableOfContents.vue'
export interface TocItem {
  id: string
  label: string
  level?: 1 | 2
}
export { default as Tabs } from './Tabs.vue'
export interface TabItem {
  id: string
  label: string
  count?: number
  disabled?: boolean
}
export { default as TechLogo } from './TechLogo.vue'

export {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from './select'

export {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from './tooltip'
