export type PartOfSpeech =
  | 'NOUN'
  | 'VERB'
  | 'ADJECTIVE'
  | 'ADVERB'
  | 'EXPRESSION'
  | 'OTHER';

export type QuestionType = 'DE_TO_EN' | 'EN_TO_DE' | 'ARTICLE' | 'EN_TO_DE_TYPED';

export type QuizScope = 'ALL' | 'YESTERDAY' | 'DUE' | 'WEAK';

export type QuizTypeFilter = 'MIXED' | QuestionType;

export interface ChapterResponse {
  id: number;
  chapterNumber: number;
  sublevel: string;
  title: string;
  topicSummary: string | null;
  totalWords: number;
  learnedWords: number;
}

export interface VocabWordResponse {
  id: number;
  chapterId: number;
  chapterNumber: number;
  chapterTitle: string;
  germanWord: string;
  article: string | null;
  pluralForm: string | null;
  partOfSpeech: PartOfSpeech;
  verbForms: string | null;
  englishMeaning: string;
  exampleDe: string | null;
  exampleEn: string | null;
  isLearned: boolean;
  learnedDate: string | null;
  correctCount: number;
  incorrectCount: number;
  lastPracticedAt: string | null;
  isCustom: boolean;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewDate: string | null;
}

export interface CreateWordRequest {
  chapterNumber: number;
  germanWord: string;
  article: string | null;
  pluralForm: string | null;
  partOfSpeech: PartOfSpeech;
  verbForms: string | null;
  englishMeaning: string;
  exampleDe: string | null;
  exampleEn: string | null;
}

export interface DailyWordResponse {
  status: 'ASSIGNED' | 'ALL_LEARNED';
  message: string | null;
  word: VocabWordResponse | null;
}

export interface QuizQuestionResponse {
  wordId: number;
  chapterNumber: number;
  questionType: QuestionType;
  prompt: string;
  options: string[];
  partOfSpeech: PartOfSpeech;
}

export interface QuizResponse {
  questions: QuizQuestionResponse[];
  totalAvailable: number;
  emptyReason: 'NO_WORDS_YESTERDAY' | 'NO_LEARNED_WORDS' | 'NO_DUE_WORDS' | 'NO_WEAK_WORDS' | null;
}

export interface PracticeSubmitRequest {
  wordId: number;
  questionType: QuestionType;
  selectedAnswer: string;
}

export interface PracticeSubmitResponse {
  correct: boolean;
  correctAnswer: string;
  word: VocabWordResponse;
}

export interface StatsResponse {
  totalWords: number;
  totalLearned: number;
  learnedToday: number;
  learnedYesterdayCount: number;
  dueToday: number;
  totalAttempts: number;
  correctAttempts: number;
  accuracyPercent: number;
}

export interface AuthUserResponse {
  id: number;
  email: string;
  displayName: string;
  username: string;
  authProvider: 'LOCAL' | 'GOOGLE' | 'BOTH' | string;
  hasPassword: boolean;
  createdAt: string | null;
}

export interface UpdateProfileRequest {
  displayName: string;
  username: string;
}

export interface ChangePasswordRequest {
  currentPassword?: string;
  newPassword: string;
}

export interface ChangePasswordResponse {
  message: string;
  user: AuthUserResponse;
}

export interface AuthResponse {
  token: string;
  user: AuthUserResponse;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  displayName: string;
  password: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface VerifyOtpRequest {
  email: string;
  otp: string;
}

export interface ResetPasswordRequest {
  email: string;
  otp: string;
  newPassword: string;
}

export interface GoogleAuthRequest {
  idToken: string;
}

export interface MessageResponse {
  message: string;
}

export interface AiExplainRequest {
  wordId: number;
  questionType: QuestionType;
  selectedAnswer: string;
  correctAnswer: string;
}

export interface AiExplainResponse {
  explanation: string;
  remainingDailyQuota: number;
}

export interface AiExampleResponse {
  wordId: number;
  exampleDe: string;
  exampleEn: string;
  cached: boolean;
  remainingDailyQuota: number;
}

export interface StudyGroupMemberStatsResponse {
  userId: number;
  displayName: string;
  totalLearned: number;
  learnedToday: number;
  dueToday: number;
  totalAttempts: number;
  correctAttempts: number;
  accuracyPercent: number;
}

export interface ErrorResponse {
  timestamp: string;
  status: number;
  error: string;
  message: string;
}
