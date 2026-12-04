import type { ListingCommissionInput } from "@/lib/constants/commission";
import type { Database } from "@/types/database.types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type AgentProfile = Database["public"]["Tables"]["agent_profiles"]["Row"];
export type Property = Database["public"]["Tables"]["properties"]["Row"];
export type PropertyImage = Database["public"]["Tables"]["property_images"]["Row"];
export type PropertyTypology = Database["public"]["Tables"]["property_typologies"]["Row"];
export type PropertyCoverageCity = Database["public"]["Tables"]["property_coverage_cities"]["Row"];
export type AffiliateLink = Database["public"]["Tables"]["affiliate_links"]["Row"];
export type LeadEvent = Database["public"]["Tables"]["lead_events"]["Row"];
export type Lead = Database["public"]["Tables"]["leads"]["Row"];
export type ChatConversation = Database["public"]["Tables"]["chat_conversations"]["Row"];
export type Subscription = Database["public"]["Tables"]["subscriptions"]["Row"];
export type Payment = Database["public"]["Tables"]["payments"]["Row"];
export type BillingInvoice = Database["public"]["Tables"]["billing_invoices"]["Row"];
export type SifenCity = Database["public"]["Tables"]["sifen_cities"]["Row"];
export type AgentRating = Database["public"]["Tables"]["agent_ratings"]["Row"];
export type ClientRequest = Database["public"]["Tables"]["client_requests"]["Row"];
export type PrivateAgreement = Database["public"]["Tables"]["private_agreements"]["Row"];
export type AgentAvailability = Database["public"]["Tables"]["agent_availability"]["Row"];
export type Agendamiento = Database["public"]["Tables"]["agendamientos"]["Row"];
export type ShortLink = Database["public"]["Tables"]["short_links"]["Row"];
export type MarketingVideo = Database["public"]["Tables"]["marketing_videos"]["Row"];
export type PropertyFlyer = Database["public"]["Tables"]["property_flyers"]["Row"];
export type AgentSocialShare = Database["public"]["Tables"]["agent_social_shares"]["Row"];
export type PanelSectionView = Database["public"]["Tables"]["panel_section_views"]["Row"];
export type AffiliateSectionView = Database["public"]["Tables"]["affiliate_section_views"]["Row"];
// Shared prop type for PanelNav (used by both the agent and affiliate
// variants) — a union of both tables' section literals, not tied to either
// one's own DB check constraint.
export type PanelSection = PanelSectionView["section"] | AffiliateSectionView["section"];

// Only the publicly readable agent_profiles columns (see lib/data/publicColumns.ts
// and migration 0088) — never the RUC, address, SIFEN or payment fields.
export type PublicAgentProfile = Pick<
  AgentProfile,
  "id" | "slug" | "bio" | "city" | "cover_image_url" | "brand_name" | "logo_url" | "is_active" | "created_at" | "updated_at"
>;

export type AgentCardData = PublicAgentProfile & {
  profile: Pick<Profile, "username" | "full_name" | "avatar_url">;
  available_count: number;
  sold_count: number;
  rating_avg: number;
  rating_count: number;
};

export type PropertyWithImages = Property & {
  property_images: PropertyImage[];
  property_typologies?: PropertyTypology[];
  property_coverage_cities?: PropertyCoverageCity[];
};

export type LeadPipelineRow = Lead & {
  property_title: string;
  property_price: number;
  property_currency: string;
  // How this listing splits the commission, so the close-deal dialog can show
  // the affiliate's reward for whatever final price the agent enters.
  commission_config: ListingCommissionInput;
  affiliate_username: string | null;
  affiliate_phone: string | null;
  affiliate_alias: string | null;
  affiliate_qr_url: string | null;
  affiliate_avatar_url: string | null;
};

export type AffiliateLeadRow = Lead & {
  property_title: string;
  agent_name: string;
  agent_phone: string | null;
};

export type AgentChatRow = ChatConversation & {
  property_title: string;
};

export type AgendamientoRow = Agendamiento & {
  property_title: string;
};

export type AffiliateLinkRow = AffiliateLink & {
  property_title: string;
  property_city: string;
  property_price: number;
  property_currency: string;
  property_status: Property["status"];
  property_listing_type: Property["listing_type"];
  agent_slug: string;
  view_count: number;
  lead_count: number;
  short_code: string | null;
};

export type AgentSocialShareRow = AgentSocialShare & {
  property_title: string;
  property_city: string;
  property_price: number;
  property_currency: string;
  property_status: Property["status"];
  property_listing_type: Property["listing_type"];
};

// A property the affiliate promoted that's now sold. Commission fields are
// only populated when the sale went through a tracked referral lead closed
// via "Trato cerrado" — a property can also be marked sold directly from the
// property form with no lead involved, in which case there's no commission.
export type AffiliateSaleNotice = {
  id: string;
  property_id: string;
  property_title: string;
  sold_at: string | null;
  agent_name: string;
  agent_phone: string | null;
  commission_amount: number;
  commission_is_estimate: boolean;
  commission_paid_at: string | null;
  report_path: string | null;
  commission_agreement_path: string | null;
};
