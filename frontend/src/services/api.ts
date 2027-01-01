import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import type { TokenResponse, ApiError } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// Token management
let accessToken: string | null = null;
let refreshPromise: Promise<string> | null = null;

export const setAccessToken = (token: string | null) => {
  accessToken = token;
  if (token) {
    localStorage.setItem('access_token', token);
  } else {
    localStorage.removeItem('access_token');
  }
};

export const getAccessToken = () => {
  if (!accessToken) {
    accessToken = localStorage.getItem('access_token');
  }
  return accessToken;
};

// Request interceptor
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiError>) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && originalRequest && !originalRequest.url?.includes('/auth/')) {
      // Token invalid/expired - clear session and return to landing
      setAccessToken(null);
      if (!window.location.pathname.startsWith('/quiz')) {
        window.location.href = '/';
      }
      return Promise.reject(error);
    }

    // Format error message
    let detail: any = error.response?.data?.detail;
    if (Array.isArray(detail)) {
      detail = detail.map((d: any) => d.msg || JSON.stringify(d)).join('; ');
    }
    const message = (typeof detail === 'string' && detail) || error.message || 'An error occurred';
    return Promise.reject(new Error(message));
  }
);

// Auth API
export const authApi = {
  demoLogin: () => api.post<TokenResponse>('/auth/demo-login', {}),
  cleanupDemo: () => api.post('/auth/cleanup-demo'),
};

// Learning Style API
export const learningStyleApi = {
  assess: (data: any) => api.post('/learning-style/assess', data),
  getProfile: () => api.get('/learning-style/profile'),
};

// Documents API
export const documentsApi = {
  upload: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    // Let axios/browser set the multipart boundary automatically
    return api.post<DocumentUploadResponse>('/documents/upload', formData);
  },
  process: (id: string) => api.post<DocumentStatusResponse>(`/documents/${id}/process`),
  getStatus: (id: string) => api.get<DocumentStatusResponse>(`/documents/${id}`),
  getTopics: (id: string) => api.get<TopicResponse[]>(`/documents/${id}/topics`),
  list: () => api.get<DocumentStatusResponse[]>('/documents'),
  delete: (id: string) => api.delete(`/documents/${id}`),
};

// Need to import types
import type { DocumentUploadResponse, DocumentStatusResponse, TopicResponse } from '../types';

// Study Plans API
export const studyPlansApi = {
  generate: (data: any) => api.post<StudyPlanResponse>('/study-plans/generate', data),
  list: () => api.get<StudyPlanResponse[]>('/study-plans'),
  get: (id: string) => api.get<StudyPlanResponse>(`/study-plans/${id}`),
  getAdaptations: (id: string) => api.get<PlanAdaptationResponse[]>(`/study-plans/${id}/adaptations`),
  adapt: (id: string, data: any) => api.post(`/study-plans/${id}/adapt`, data),
  updateTopic: (planId: string, topicId: string, data: any) => api.patch(`/study-plans/${planId}/topics/${topicId}`, data),
};

import type { StudyPlanResponse, PlanAdaptationResponse } from '../types';

// Questions API
export const questionsApi = {
  generate: (data: any) => api.post<QuestionResponse[]>('/questions/generate', data),
  answer: (questionId: string, data: any) => api.post<QuestionAttemptResponse>(`/questions/${questionId}/answer`, data),
  getTopicQuestions: (topicId: string) => api.get<QuestionResponse[]>(`/questions/topic/${topicId}`),
  generateExam: (data: any) => api.post<ExamResponse>('/questions/exam/generate', data),
  submitExam: (data: any) => api.post<ExamResultResponse>('/questions/exam/submit', data),
};

import type { QuestionResponse, QuestionAttemptResponse, ExamResponse, ExamResultResponse } from '../types';

// Explanations API
export const explanationsApi = {
  explain: (data: any) => api.post<ExplainResponse>('/explain', data),
  getHistory: () => api.get<ExplainResponse[]>('/explain/history'),
  getSuggested: () => api.get<{ suggested_concepts: any[] }>('/explain/concepts/suggested'),
};

import type { ExplainResponse } from '../types';

// Progress API
export const progressApi = {
  getDashboard: () => api.get<ProgressResponse>('/progress'),
  getTopicProgress: (topicId: string) => api.get(`/progress/topic/${topicId}`),
  getStreak: () => api.get('/progress/streak'),
  getHeatmap: (days: number = 90) => api.get(`/progress/heatmap?days=${days}`),
};

import type { ProgressResponse } from '../types';

export default api;