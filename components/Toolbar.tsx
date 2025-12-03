import React from 'react';
import { ZoomIn, ZoomOut, Download, ChevronLeft, ChevronRight, Upload, Undo, Redo } from 'lucide-react';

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
  canRedo
}) => {
  return (
    <div className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 shadow-sm z-20 relative">
      <div className="flex items-center gap-4">
        {/* Logo and Title */}
        <div className="flex items-center gap-2 mr-4">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">AI</span>
          </div>
          <div>
            <h1 className="font-bold text-gray-800 text-sm leading-tight">LuminaPDF</h1>
            <p className="text-[10px] text-gray-500 uppercase tracking-wider">Editor</p>
          </div>
        </div>
        
        <div className="h-8 w-px bg-gray-200 mx-2 hidden md:block"></div>
        
        {/* Upload Button */}
        <button 
          onClick={onUploadClick}
          className="flex items-center gap-2 text-xs font-medium text-gray-600 hover:text-indigo-600 transition-colors bg-gray-50 hover:bg-indigo-50 px-3 py-2 rounded-md"
        >
          <Upload size={14} />
          {fileName ? (fileName.length > 20 ? fileName.substring(0, 18) + '...' : fileName) : 'Upload PDF'}
        </button>
      </div>

      {/* Center Controls */}
      <div className="flex items-center gap-4">
         {/* Undo/Redo */}
        <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1 hidden sm:flex">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1.5 rounded-md hover:bg-white hover:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent disabled:shadow-none transition-all text-gray-600"
            title="Undo (Ctrl+Z)"
          >
            <Undo size={16} />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1.5 rounded-md hover:bg-white hover:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent disabled:shadow-none transition-all text-gray-600"
            title="Redo (Ctrl+Y)"
          >
            <Redo size={16} />
          </button>
        </div>

        {/* Pager */}
        <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
          <button
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            className="p-1.5 rounded-md hover:bg-white hover:shadow-sm disabled:opacity-40 disabled:hover:bg-transparent disabled:shadow-none transition-all text-gray-600"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="text-xs font-medium text-gray-600 min-w-[3rem] text-center select-none">
            {currentPage} / {totalPages || 1}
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
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1 hidden sm:flex">
          <button onClick={onZoomOut} className="p-1.5 rounded-md hover:bg-white hover:shadow-sm transition-all text-gray-600">
            <ZoomOut size={16} />
          </button>
          <span className="text-xs font-medium text-gray-600 min-w-[3rem] text-center select-none">
            {Math.round(scale * 100)}%
          </span>
          <button onClick={onZoomIn} className="p-1.5 rounded-md hover:bg-white hover:shadow-sm transition-all text-gray-600">
            <ZoomIn size={16} />
          </button>
        </div>

        <button 
          onClick={onDownload}
          disabled={!fileName || isSaving}
          className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
        >
          {isSaving ? (
            <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
          ) : (
            <Download size={16} />
          )}
          <span className="hidden sm:inline">Download</span>
        </button>
      </div>
    </div>
  );
};