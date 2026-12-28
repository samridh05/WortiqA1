import type {
  AiExampleResponse,
  AiExplainRequest,
  AiExplainResponse,
  AuthResponse,
  AuthUserResponse,
  ChangePasswordRequest,
  ChangePasswordResponse,
  ChapterResponse,
  CreateWordRequest,
  DailyWordResponse,
  ErrorResponse,
  ForgotPasswordRequest,
  GoogleAuthRequest,
  LoginRequest,
  MessageResponse,
  PracticeSubmitRequest,
  PracticeSubmitResponse,
  QuizResponse,
  QuizScope,
  QuizTypeFilter,
  RegisterRequest,
  ResetPasswordRequest,
  StatsResponse,
  StudyGroupMemberStatsResponse,
  UpdateProfileRequest,
  VerifyOtpRequest,
  VocabWordResponse,
} from '../types/api';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export const TOKEN_STORAGE_KEY = 'netzwerk_a1_token';

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token && token.trim().length > 0) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors (e.g., restricted browser contexts)
  }
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly error: string;

  constructor(status: number, error: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.error = error;
  }
}

function buildQuery(params: Record<string, string | number | boolean | number[] | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      sp.set(key, value.join(','));
    } else {
      sp.set(key, String(value));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

function isPublicAuthPath(path: string): boolean {
  const cleanPath = path.split('?')[0];
  return (
    cleanPath === '/auth/login' ||
    cleanPath === '/auth/register' ||
    cleanPath === '/auth/forgot-password' ||
    cleanPath === '/auth/verify-otp' ||
    cleanPath === '/auth/reset-password' ||
    cleanPath === '/auth/oauth/google'
  );
}

async function fetchWithAuth(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = getStoredToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      0,
      'Network Error',
      'Server is waking up or temporarily unreachable. Please wait a few seconds and try again.'
    );
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      !isPublicAuthPath(path) &&
      unauthorizedHandler &&
      token !== null &&
      getStoredToken() === token
    ) {
      unauthorizedHandler();
    }

    let parsed: Partial<ErrorResponse> | null = null;
    try {
      parsed = (await response.json()) as Partial<ErrorResponse>;
    } catch {
      parsed = null;
    }

    throw new ApiError(
      parsed?.status ?? response.status,
      parsed?.error ?? (response.statusText || 'Request Failed'),
      parsed?.message ?? `Request failed with status ${response.status}`
    );
  }

  return response;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetchWithAuth(path, init);

  if (response.status === 204 || response.headers.get('content-length') === '0') {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function login(payload: LoginRequest): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function register(payload: RegisterRequest): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function forgotPassword(payload: ForgotPasswordRequest): Promise<MessageResponse> {
  return request<MessageResponse>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyOtp(payload: VerifyOtpRequest): Promise<MessageResponse> {
  return request<MessageResponse>('/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resetPassword(payload: ResetPasswordRequest): Promise<MessageResponse> {
  return request<MessageResponse>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginWithGoogle(payload: GoogleAuthRequest): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/oauth/google', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getMe(signal?: AbortSignal): Promise<AuthUserResponse> {
  return request<AuthUserResponse>('/auth/me', signal ? { signal } : undefined);
}

export function updateProfile(payload: UpdateProfileRequest): Promise<AuthUserResponse> {
  return request<AuthUserResponse>('/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function changePassword(
  payload: ChangePasswordRequest
): Promise<ChangePasswordResponse> {
  return request<ChangePasswordResponse>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getChapters(signal?: AbortSignal): Promise<ChapterResponse[]> {
  return request<ChapterResponse[]>('/chapters', signal ? { signal } : undefined);
}

export function getDailyWord(
  chapters?: number[],
  signal?: AbortSignal
): Promise<DailyWordResponse> {
  return request<DailyWordResponse>(
    `/learn/daily${buildQuery({ chapters })}`,
    signal ? { signal } : undefined
  );
}

export function getRandomWord(
  chapters?: number[],
  excludeWordId?: number,
  signal?: AbortSignal
): Promise<DailyWordResponse> {
  return request<DailyWordResponse>(
    `/learn/random${buildQuery({ chapters, excludeWordId })}`,
    signal ? { signal } : undefined
  );
}

export function markWordLearned(id: number): Promise<VocabWordResponse> {
  return request<VocabWordResponse>(`/words/${id}/learn`, {
    method: 'POST',
  });
}

export interface GetQuizParams {
  scope?: QuizScope;
  chapters?: number[];
  type?: QuizTypeFilter;
  limit?: number;
  signal?: AbortSignal;
}

export function getQuiz(params: GetQuizParams = {}): Promise<QuizResponse> {
  return request<QuizResponse>(
    `/practice/quiz${buildQuery({
      scope: params.scope,
      chapters: params.chapters,
      type: params.type,
      limit: params.limit,
    })}`,
    params.signal ? { signal: params.signal } : undefined
  );
}

export function submitPracticeAnswer(
  payload: PracticeSubmitRequest
): Promise<PracticeSubmitResponse> {
  return request<PracticeSubmitResponse>('/practice/submit', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface GetWordsParams {
  chapterNumber?: number;
  chapters?: number[];
  learned?: boolean;
  signal?: AbortSignal;
}

export function getWords(params: GetWordsParams = {}): Promise<VocabWordResponse[]> {
  return request<VocabWordResponse[]>(
    `/words${buildQuery({
      chapterNumber: params.chapterNumber,
      chapters: params.chapters,
      learned: params.learned,
    })}`,
    params.signal ? { signal: params.signal } : undefined
  );
}

export function createWord(payload: CreateWordRequest): Promise<VocabWordResponse> {
  return request<VocabWordResponse>('/words', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteWord(id: number): Promise<void> {
  return request<void>(`/words/${id}`, {
    method: 'DELETE',
  });
}

export function getStats(signal?: AbortSignal): Promise<StatsResponse> {
  return request<StatsResponse>('/stats', signal ? { signal } : undefined);
}

export function getStudyGroupStats(
  signal?: AbortSignal
): Promise<StudyGroupMemberStatsResponse[]> {
  return request<StudyGroupMemberStatsResponse[]>(
    '/stats/group',
    signal ? { signal } : undefined
  );
}

export async function exportProgress(format: 'json' | 'csv'): Promise<Blob> {
  const response = await fetchWithAuth(`/stats/export${buildQuery({ format })}`);
  return response.blob();
}

export function explainWrongAnswer(payload: AiExplainRequest): Promise<AiExplainResponse> {
  return request<AiExplainResponse>('/ai/explain', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function generateWordExample(wordId: number): Promise<AiExampleResponse> {
  return request<AiExampleResponse>(`/ai/words/${wordId}/example`, {
    method: 'POST',
  });
}
