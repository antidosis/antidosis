/** Shared shapes for the admin control room (mirror of /api/v1/admin/* responses). */

export interface AdminAlerts {
  counts: {
    openReports: number;
    pendingVerifications: number;
    openSupportTickets: number;
    escalatedDisputes: number;
    recentBans: number;
    regulatedAlerts: number;
  };
  reports: {
    id: string;
    reason: string;
    targetType: string;
    targetId: string;
    createdAt: string;
    reporter: { fullName: string | null; email: string };
  }[];
  verifications: {
    id: string;
    type: string;
    title: string;
    createdAt: string;
    profile: { fullName: string | null; email: string };
  }[];
  supportTickets: {
    id: string;
    reference: string;
    subject: string;
    status: string;
    createdAt: string;
    profile: { fullName: string | null; handle: string | null };
  }[];
  disputes: {
    id: string;
    cancelEscalatedAt: string | null;
    cancelRequestedAt: string | null;
    cancelReason: string | null;
    need: { title: string } | null;
  }[];
  bans: {
    id: string;
    fullName: string | null;
    email: string;
    bannedAt: string | null;
    bannedReason: string | null;
  }[];
  regulated: {
    needId: string;
    needTitle: string;
    category: string | null;
    posterName: string;
    missing: string[];
  }[];
}

export interface AdminStats {
  totalUsers: number;
  totalNeeds: number;
  totalContracts: number;
  totalCredentials: number;
  pendingVerifications: number;
  totalVerified: number;
  recentNeeds: number;
  recentContracts: number;
  pendingContractCancellations: number;
  trust: {
    reports7d: number;
    reports30d: number;
    avgResolutionHours: number | null;
    topReasons: { reason: string; count: number }[];
    watchlistCount: number;
    watchlist: { id: string; fullName: string | null; email: string; reportScore: number }[];
  };
}
