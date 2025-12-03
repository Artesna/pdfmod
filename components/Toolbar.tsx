import React from 'react';
import { ZoomIn, ZoomOut, Download, ChevronLeft, ChevronRight, Upload, Undo, Redo, FileText, MousePointer2, TextCursor } from 'lucide-react';
import { Tool } from '../types';

interface ToolbarProps {
  scale: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onDownload: () => void;
  onUploadClick: () => void;
  fileName: string | null;
  isSaving: boolean;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  activeTool: Tool;
  onToolChange: (tool: Tool) => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  scale,
  onZoomIn,
  onZoomOut,
  currentPage,
  totalPages,
  onPageChange,
  onDownload,
  onUploadClick,
  fileName,
  isSaving,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  activeTool,
  onToolChange
}) => {
  return (
    <div className="h-16 bg-white/80 backdrop-blur-md border-b border-gray-200/50 flex items-center justify-between px-6 shadow-sm z-30 sticky top-0">
      <div className="flex items-center gap-6">
        {/* Logo and Title */}
        <div className="flex items-center gap-3 select-none">
          <div className="w-9 h-9 bg-gradient-to-br from-indigo-600 to-violet-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200">
            <span className="text-white font-bold text-sm tracking-tight">AI</span>
          </div>
          <div>
            <h1 className="font-bold text-gray-800 text-sm leading-tight tracking-tight">LuminaPDF</h1>
            <p className="text-[10px] text-gray-500 font-medium tracking-wide uppercase">Editor Workspace</p>
          </div>
        </div>
        
        <div className="h-6 w-px bg-gray-200 mx-2 hidden md:block"></div>
        
        {/* Upload Button */}
        <button 
          onClick={onUploadClick}
          className="group flex items-center gap-2 text-xs font-semibold text-gray-600 hover:text-indigo-600 transition-all bg-white hover:bg-indigo-50 border border-gray-200 hover:border-indigo-100 px-3 py-2 rounded-lg shadow-sm hover:shadow-md"
        >
          {fileName ? (
            <>
              <FileText size={14} className="text-indigo-500" />
              <span className="max-w-[150px] truncate">{fileName}</span>
            </>
          ) : (
            <>
              <Upload size={14} />
              Upload PDF
            </>
          )}
        </button>
      </div>

      {/* Center Controls */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hidden lg:flex items-center gap-4">
         {/* Tools */}
         <div className="flex items-center gap-0.5 bg-gray-100/80 p-1 rounded-lg border border-gray-200/50">
          <button
            onClick={() => onToolChange('cursor')}
            className={`p-1.5 rounded-md transition-all ${activeTool === 'cursor' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:bg-white/50'}`}
            title="Selection Tool"
          >
            <MousePointer2 size={15} />
          </button>
          <button
            onClick={() => onToolChange('text-select')}
            className={`p-1.5 rounded-md transition-all ${activeTool === 'text-select' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-600 hover:bg-white/50'}`}
            title="Text Selection Tool"
          >
            <TextCursor size={15} />
          </button>
        </div>

        <div className="w-px h-6 bg-gray-200" />

         {/* Undo/Redo */}
        <div className="flex items-center gap-0.5 bg-gray-100/80 p-1 rounded-lg border border-gray-200/50">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1.5 rounded-md hover:bg-white hover:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent disabled:shadow-none transition-all text-gray-600"
            title="Undo (Ctrl+Z)"
          >
            <Undo size={15} />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1.5 rounded-md hover:bg-white hover:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent disabled:shadow-none transition-all text-gray-600"
            title="Redo (Ctrl+Y)"
          >
            <Redo size={15} />
          </button>
        </div>

        {/* Pager */}
        <div className="flex items-center gap-2 bg-gray-100/80 p-1 rounded-lg border border-gray-200/50 shadow-sm">
          <button
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            className="p-1.5 rounded-md hover:bg-white hover:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent disabled:shadow-none transition-all text-gray-600"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="text-xs font-semibold text-gray-600 min-w-[3rem] text-center select-none tabular-nums">
            {currentPage} <span className="text-gray-400 font-normal">/</span> {totalPages || 1}
          </span>
          <button
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            className="p-1.5 rounded-md hover:bg-white hover:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent disabled:shadow-none transition-all text-gray-600"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1 bg-gray-100/80 p-1 rounded-lg border border-gray-200/50 hidden sm:flex">
          <button onClick={onZoomOut} className="p-1.5 rounded-md hover:bg-white hover:shadow-sm transition-all text-gray-600">
            <ZoomOut size={15} />
          </button>
          <span className="text-xs font-semibold text-gray-600 min-w-[3rem] text-center select-none tabular-nums">
            {Math.round(scale * 100)}%
          </span>
          <button onClick={onZoomIn} className="p-1.5 rounded-md hover:bg-white hover:shadow-sm transition-all text-gray-600">
            <ZoomIn size={15} />
          </button>
        </div>

        <button 
          onClick={onDownload}
          disabled={!fileName || isSaving}
          className="group flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md shadow-indigo-200 hover:shadow-lg hover:shadow-indigo-300 hover:-translate-y-0.5"
        >
          {isSaving ? (
            <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
          ) : (
            <Download size={16} className="group-hover:scale-110 transition-transform" />
          )}
          <span className="hidden sm:inline">Download</span>
        </button>
      </div>
    </div>
  );
};