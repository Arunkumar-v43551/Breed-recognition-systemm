export interface AnalysisResult {
  breedName: string;
  breedConfidence: number;
  breedInfo: string;
  healthStatus: 'Healthy' | 'Potential Disease Detected' | 'Uncertain';
  healthStatusDisplay?: string;
  healthAnalysis: string;
  medicalAdvice: string[];
  vetRecommendation: string;
  governmentSchemes: {
    name: string;
    description: string;
    url?: string;
  }[];
}

export interface Language {
  code: string;
  name: string;
}

export interface User {
  id: number;
  email: string;
  role: 'admin' | 'user';
}

export interface ActivityLogEntry {
  id: number;
  userEmail: string;
  breedName: string;
  timestamp: Date;
  confidence: number;
}