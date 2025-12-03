import React, { useState, useEffect, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { Toolbar } from './components/Toolbar';
import { AISidebar } from './components/AISidebar';
import { AppStatus, Annotation, FontFamily } from './types';
import { getPDFDocument, renderPageToCanvas, extractTextFromPDF, saveEditedPDF } from './services/pdfService';
import { improveText } from './services/geminiService';
import { Plus, Trash2, Wand2, Type, Palette, Minus, Type as TypeIcon } from 'lucide-react';

const COLORS = ['#000000', '#EF4444', '#22C55E', '#3B82F6', '#F59E0B', '#6366F1'];
const FONT_SIZES = [10, 12, 14, 16, 18, 24, 32];
const FONTS: { label: string; value: FontFamily }[] = [
  { label: 'Sans', value: 'Helvetica' },
  { label: 'Serif', value: 'Times-Roman' },
  { label: 'Mono', value: 'Courier' },
];

const App: React.FC = () => {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [scale, setScale] = useState(1.0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rawPdfBytes, setRawPdfBytes] = useState<ArrayBuffer | null>(null);
  const [fullText, setFullText] = useState("");
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  
  // History for Undo/Redo
  const [history, setHistory] = useState<Annotation[][]>([]);
  const [redoStack, setRedoStack] = useState<Annotation[][]>([]);
  const editStartSnapshotRef = useRef<Annotation[] | null>(null);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Load page when current page or pdfDoc changes
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;

    let isRendered = false;

    const render = async () => {
      try {
        await renderPageToCanvas(pdfDoc, currentPage, canvasRef.current!, scale);
        isRendered = true;
      } catch (error) {
        console.error("Render error:", error);
      }
    };

    render();

    return () => { isRendered = false; };
  }, [pdfDoc, currentPage, scale]);

  // Click outside handler to deselect annotations
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      // If clicking inside the container but not on an annotation, we might want to create a new one,
      // handled by handleCanvasClick. If clicking elsewhere (sidebar, toolbar), deselect.
      // Actually handleCanvasClick deals with creation. We just need to deselect if not clicking an annotation.
      if (!(e.target as HTMLElement).closest('.annotation-wrapper') && !(e.target as HTMLElement).closest('.annotation-toolbar')) {
        setActiveAnnotationId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard shortcuts for Undo/Redo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [history, redoStack, annotations]);

  const addToHistory = () => {
    setHistory(prev => [...prev, annotations]);
    setRedoStack([]);
  };

  const undo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    const newHistory = history.slice(0, history.length - 1);
    setRedoStack(prev => [...prev, annotations]);
    setAnnotations(previous);
    setHistory(newHistory);
    setActiveAnnotationId(null);
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const newRedoStack = redoStack.slice(0, redoStack.length - 1);
    setHistory(prev => [...prev, annotations]);
    setAnnotations(next);
    setRedoStack(newRedoStack);
    setActiveAnnotationId(null);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setStatus(AppStatus.LOADING_PDF);
    setFileName(file.name);
    setAnnotations([]); // Clear previous annotations
    setHistory([]);
    setRedoStack([]);
    setActiveAnnotationId(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      setRawPdfBytes(arrayBuffer);
      
      const loadedPdf = await getPDFDocument(arrayBuffer.slice(0));
      setPdfDoc(loadedPdf);
      setTotalPages(loadedPdf.numPages);
      setCurrentPage(1);
      
      // Extract text for AI
      const text = await extractTextFromPDF(loadedPdf);
      setFullText(text);
      
      setStatus(AppStatus.READY);
    } catch (error) {
      console.error("Load failed", error);
      setStatus(AppStatus.ERROR);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pdfDoc) return;
    
    // If clicking on an annotation, stop (handled by annotation click)
    if ((e.target as HTMLElement).closest('.annotation-wrapper')) return;
    
    const rect = containerRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const pdfX = x / scale;
    const pdfY = y / scale;

    const newAnnotation: Annotation = {
      id: Date.now().toString(),
      page: currentPage,
      x: pdfX,
      y: pdfY,
      text: "Type here...",
      width: 200,
      height: 30,
      isEditing: true,
      color: '#000000',
      fontSize: 12,
      fontFamily: 'Helvetica'
    };

    addToHistory();
    setAnnotations([...annotations, newAnnotation]);
    setActiveAnnotationId(newAnnotation.id);
  };

  const updateAnnotation = (id: string, updates: Partial<Annotation>) => {
    setAnnotations(annotations.map(ann => ann.id === id ? { ...ann, ...updates } : ann));
  };

  const deleteAnnotation = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    addToHistory();
    setAnnotations(annotations.filter(ann => ann.id !== id));
    if (activeAnnotationId === id) setActiveAnnotationId(null);
  };

  const improveAnnotation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const ann = annotations.find(a => a.id === id);
    if (!ann || !ann.text) return;

    addToHistory();
    setStatus(AppStatus.PROCESSING_AI);
    try {
      const improved = await improveText(ann.text);
      updateAnnotation(id, { text: improved.trim() });
    } finally {
      setStatus(AppStatus.READY);
    }
  };

  const handleDownload = async () => {
    if (!rawPdfBytes) return;
    setStatus(AppStatus.SAVING);
    try {
      const editedBytes = await saveEditedPDF(rawPdfBytes, annotations);
      const blob = new Blob([editedBytes], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `edited_${fileName}`;
      link.click();
    } catch (e) {
      console.error(e);
      alert("Failed to save PDF");
    } finally {
      setStatus(AppStatus.READY);
    }
  };

  const getFontFamilyStyle = (font: FontFamily) => {
    switch (font) {
      case 'Courier': return 'font-mono';
      case 'Times-Roman': return 'font-serif';
      default: return 'font-sans';
    }
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-gray-50">
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileUpload} 
        accept="application/pdf" 
        className="hidden" 
      />
      
      <Toolbar 
        scale={scale}
        onZoomIn={() => setScale(s => Math.min(s + 0.25, 3))}
        onZoomOut={() => setScale(s => Math.max(s - 0.25, 0.5))}
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        onDownload={handleDownload}
        onUploadClick={() => fileInputRef.current?.click()}
        fileName={fileName}
        isSaving={status === AppStatus.SAVING}
        onUndo={undo}
        onRedo={redo}
        canUndo={history.length > 0}
        canRedo={redoStack.length > 0}
      />

      <div className="flex flex-1 overflow-hidden relative">
        {/* Main Canvas Area */}
        <div className="flex-1 overflow-auto bg-gray-100 flex justify-center p-8 relative" id="scroll-container">
          {status === AppStatus.LOADING_PDF && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-100/80 z-50">
              <div className="flex flex-col items-center gap-3">
                <div className="animate-spin h-8 w-8 border-4 border-indigo-600 border-t-transparent rounded-full" />
                <p className="text-sm font-medium text-gray-600">Loading Document...</p>
              </div>
            </div>
          )}

          {!pdfDoc && status !== AppStatus.LOADING_PDF && (
             <div className="flex flex-col items-center justify-center h-full max-w-md text-center p-6">
                <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center mb-6">
                  <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-lg flex items-center justify-center">
                    <Plus size={24} />
                  </div>
                </div>
                <h2 className="text-xl font-bold text-gray-900 mb-2">No PDF Loaded</h2>
                <p className="text-gray-500 mb-8">Upload a PDF document to start editing, annotating, and summarizing with AI.</p>
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-medium shadow-lg shadow-indigo-200 hover:shadow-indigo-300 hover:translate-y-[-2px] transition-all"
                >
                  Select PDF File
                </button>
             </div>
          )}

          {/* Rendering Container */}
          {pdfDoc && (
            <div 
              ref={containerRef}
              className="relative bg-white shadow-xl shadow-gray-200/50 transition-all duration-200 ease-out"
              onClick={handleCanvasClick}
              style={{ 
                width: canvasRef.current?.width ? canvasRef.current.width / window.devicePixelRatio : 'auto', 
                height: canvasRef.current?.height ? canvasRef.current.height / window.devicePixelRatio : 'auto',
                cursor: 'text'
              }}
            >
              <canvas ref={canvasRef} className="block pointer-events-none" />
              
              {/* Annotations Layer */}
              {annotations.filter(a => a.page === currentPage).map(ann => {
                const isActive = activeAnnotationId === ann.id;
                
                return (
                  <div
                    key={ann.id}
                    className="annotation-wrapper absolute"
                    onClick={(e) => { e.stopPropagation(); setActiveAnnotationId(ann.id); }}
                    style={{
                      left: ann.x * scale,
                      top: ann.y * scale,
                      transform: 'translateY(-50%)',
                      zIndex: isActive ? 50 : 10
                    }}
                  >
                    {/* Input Field */}
                    <div className={`relative transition-all duration-200 ${isActive ? 'ring-2 ring-indigo-500/30 bg-indigo-50/10 rounded-md p-1 -m-1' : ''}`}>
                        <input
                            type="text"
                            value={ann.text}
                            onChange={(e) => updateAnnotation(ann.id, { text: e.target.value })}
                            onFocus={() => {
                              editStartSnapshotRef.current = annotations;
                            }}
                            onBlur={() => {
                              if (editStartSnapshotRef.current && JSON.stringify(editStartSnapshotRef.current) !== JSON.stringify(annotations)) {
                                  // Push the SNAPSHOT (old state) to history, since 'annotations' is the new state
                                  setHistory(prev => [...prev, editStartSnapshotRef.current!]);
                                  setRedoStack([]);
                              }
                              editStartSnapshotRef.current = null;
                            }}
                            className={`bg-transparent border-none outline-none transition-colors ${getFontFamilyStyle(ann.fontFamily)}`}
                            style={{ 
                                fontSize: `${ann.fontSize * scale}px`,
                                color: ann.color,
                                minWidth: '100px',
                                width: `${Math.max(ann.text.length * (ann.fontSize * 0.6) * scale, 100)}px`
                            }}
                            autoFocus={isActive}
                        />
                    </div>
                    
                    {/* Annotation Toolbar - Positioned Below */}
                    {isActive && (
                      <div className="annotation-toolbar absolute top-full mt-2 left-0 bg-white shadow-xl rounded-lg border border-gray-100 p-1.5 flex items-center gap-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150 min-w-max">
                        {/* Font Size */}
                        <div className="flex items-center bg-gray-50 rounded border border-gray-200">
                          <button 
                            onClick={(e) => {
                                e.stopPropagation();
                                addToHistory();
                                const idx = FONT_SIZES.indexOf(ann.fontSize);
                                if (idx > 0) updateAnnotation(ann.id, { fontSize: FONT_SIZES[idx - 1] });
                            }}
                            className="p-1 hover:bg-gray-100 text-gray-600"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="text-[10px] font-medium w-6 text-center">{ann.fontSize}</span>
                          <button 
                             onClick={(e) => {
                                e.stopPropagation();
                                addToHistory();
                                const idx = FONT_SIZES.indexOf(ann.fontSize);
                                if (idx < FONT_SIZES.length - 1) updateAnnotation(ann.id, { fontSize: FONT_SIZES[idx + 1] });
                            }}
                            className="p-1 hover:bg-gray-100 text-gray-600"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        
                        <div className="w-px h-4 bg-gray-200" />
                        
                        {/* Font Family */}
                        <div className="flex gap-0.5 bg-gray-50 rounded p-0.5 border border-gray-200">
                          {FONTS.map(font => (
                            <button
                                key={font.value}
                                onClick={(e) => { e.stopPropagation(); addToHistory(); updateAnnotation(ann.id, { fontFamily: font.value }); }}
                                className={`p-1 rounded text-[10px] font-medium transition-colors ${ann.fontFamily === font.value ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-500 hover:text-gray-700'}`}
                            >
                              {font.label.charAt(0)}
                            </button>
                          ))}
                        </div>

                        <div className="w-px h-4 bg-gray-200" />

                        {/* Colors */}
                        <div className="flex items-center gap-1">
                          {COLORS.map(c => (
                            <button
                                key={c}
                                onClick={(e) => { e.stopPropagation(); addToHistory(); updateAnnotation(ann.id, { color: c }); }}
                                className={`w-4 h-4 rounded-full border border-gray-200 transition-transform ${ann.color === c ? 'scale-125 ring-2 ring-offset-1 ring-gray-200' : 'hover:scale-110'}`}
                                style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>

                        <div className="w-px h-4 bg-gray-200" />

                        {/* Actions */}
                        <button 
                          onClick={(e) => improveAnnotation(e, ann.id)}
                          className="p-1.5 hover:bg-indigo-50 text-indigo-600 rounded transition-colors"
                          title="AI Improve"
                        >
                          <Wand2 size={14} />
                        </button>
                        <button 
                          onClick={(e) => deleteAnnotation(e, ann.id)}
                          className="p-1.5 hover:bg-red-50 text-red-500 rounded transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <AISidebar fullText={fullText} status={status} setStatus={setStatus} />
      </div>
    </div>
  );
};

export default App;