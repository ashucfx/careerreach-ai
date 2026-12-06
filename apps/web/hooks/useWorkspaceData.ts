"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { apiRequest } from "@/lib/api";
import type {
  Campaign,
  Company,
  GmailStatus,
  InboxSummary,
  Integration,
  Job,
  JobLead,
  Message,
  Profile,
  Recruiter,
  Resume,
  User,
} from "@/lib/types";

export interface UseWorkspaceDataOptions {
  onUserLoaded?: (user: User) => void;
}

export interface UseWorkspaceDataReturn {
  profile: Profile | null;
  resumes: Resume[];
  jobs: Job[];
  jobLeads: JobLead[];
  recruiters: Recruiter[];
  campaigns: Campaign[];
  companies: Company[];
  messages: Message[];
  inboxSummary: InboxSummary | null;
  gmailStatus: GmailStatus | null;
  researchIntegration: Integration | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  setProfile: (profile: Profile | null) => void;
  clearError: () => void;
  refresh: () => Promise<void>;
  reset: () => void;
}

const EMPTY_ARRAY: never[] = [];

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong while loading workspace data.";
}

export function useWorkspaceData(
  token: string | null,
  options?: UseWorkspaceDataOptions,
): UseWorkspaceDataReturn {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobLeads, setJobLeads] = useState<JobLead[]>([]);
  const [recruiters, setRecruiters] = useState<Recruiter[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inboxSummary, setInboxSummary] = useState<InboxSummary | null>(null);
  const [gmailStatus, setGmailStatus] = useState<GmailStatus | null>(null);
  const [researchIntegration, setResearchIntegration] = useState<Integration | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasLoadedRef = useRef(false);
  const requestIdRef = useRef(0);
  const onUserLoadedRef = useRef(options?.onUserLoaded);

  useEffect(() => {
    onUserLoadedRef.current = options?.onUserLoaded;
  }, [options?.onUserLoaded]);

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    hasLoadedRef.current = false;
    setProfile(null);
    setResumes([]);
    setJobs([]);
    setJobLeads([]);
    setRecruiters([]);
    setCampaigns([]);
    setCompanies([]);
    setMessages([]);
    setInboxSummary(null);
    setGmailStatus(null);
    setResearchIntegration(null);
    setLoading(false);
    setRefreshing(false);
    setError(null);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const fetchAll = useCallback(async (accessToken: string) => {
    const requestId = ++requestIdRef.current;
    const isInitial = !hasLoadedRef.current;
    if (isInitial) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError(null);

    const isStale = () => requestId !== requestIdRef.current;

    const loadSlice = async <T,>(
      path: string,
      apply: (value: T) => void,
      allowNotFound = false,
      fallbackValue?: T,
    ) => {
      try {
        const data = await apiRequest<T>(path, accessToken);
        if (!isStale()) apply(data);
      } catch (err) {
        if (isStale()) return;
        const message = getErrorMessage(err);
        if (allowNotFound && message.toLowerCase().includes("not found")) {
          if (fallbackValue !== undefined) apply(fallbackValue);
          return;
        }
        setError((current) => current ?? message);
      }
    };

    try {
      await Promise.all([
        loadSlice<User>("/auth/me", (user) => onUserLoadedRef.current?.(user)),
        loadSlice<Profile | null>("/profile", setProfile, true, null),
        loadSlice<Resume[]>("/resumes", setResumes),
        loadSlice<Job[]>("/jobs", setJobs),
        loadSlice<JobLead[]>("/jobs/leads", setJobLeads),
        loadSlice<Recruiter[]>("/recruiters", setRecruiters),
        loadSlice<Campaign[]>("/campaigns", setCampaigns),
        loadSlice<Company[]>("/companies/research", setCompanies),
        loadSlice<Message[]>("/inbox/messages", setMessages),
        loadSlice<InboxSummary>("/inbox/summary", setInboxSummary),
        loadSlice<GmailStatus>("/integrations/google-mail", setGmailStatus),
        loadSlice<Integration[]>("/integrations", (items) =>
          setResearchIntegration(items[0] ?? null),
        ),
      ]);
      if (!isStale()) {
        hasLoadedRef.current = true;
      }
    } finally {
      if (!isStale()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!token) {
      requestIdRef.current += 1;
      hasLoadedRef.current = false;
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        return fetchAll(token);
      }
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAll, token]);

  const refresh = useCallback(async () => {
    if (!token) return;
    await fetchAll(token);
  }, [fetchAll, token]);

  return {
    profile: token ? profile : null,
    resumes: token ? resumes : EMPTY_ARRAY,
    jobs: token ? jobs : EMPTY_ARRAY,
    jobLeads: token ? jobLeads : EMPTY_ARRAY,
    recruiters: token ? recruiters : EMPTY_ARRAY,
    campaigns: token ? campaigns : EMPTY_ARRAY,
    companies: token ? companies : EMPTY_ARRAY,
    messages: token ? messages : EMPTY_ARRAY,
    inboxSummary: token ? inboxSummary : null,
    gmailStatus: token ? gmailStatus : null,
    researchIntegration: token ? researchIntegration : null,
    loading: token ? loading : false,
    refreshing: token ? refreshing : false,
    error: token ? error : null,
    setProfile,
    clearError,
    refresh,
    reset,
  };
}
