
export type FontFamily = 'Helvetica' | 'Times-Roman' | 'Courier';

export type Tool = 'cursor' | 'text-select';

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
  isOverlay?: boolean; // If true, draws a background to hide original text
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

export interface SelectionPopup {
  x: number;
  y: number;
  text: string;
  pdfX: number;
  pdfY: number;
  width: number;
  height: number;
}

export type SidebarMode = 'summary' | 'editor';

export interface EditorData {
  originalText: string;
  page: number;
  x: number;
  y: number;
}

export interface AlignmentGuide {
  type: 'vertical' | 'horizontal';
  position: number; // PDF coordinate
}
