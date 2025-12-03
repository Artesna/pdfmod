export type FontFamily = 'Helvetica' | 'Times-Roman' | 'Courier';

export interface Annotation {
  id: string;
  page: number; // 1-based index
  x: number; // PDF Point coordinate
  y: number; // PDF Point coordinate
  text: string;
  width: number;
  height: number;
  isEditing: boolean;
  color: string;
  fontSize: number;
  fontFamily: FontFamily;
}

export interface PDFMetadata {
  name: string;
  pageCount: number;
  size: number;
}

export enum AppStatus {
  IDLE = 'IDLE',
  LOADING_PDF = 'LOADING_PDF',
  PROCESSING_AI = 'PROCESSING_AI',
  SAVING = 'SAVING',
  READY = 'READY',
  ERROR = 'ERROR'
}

export interface AIResponse {
  summary?: string;
  suggestions?: string[];
}