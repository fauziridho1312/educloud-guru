import React, { useEffect, useRef } from 'react';
import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Underline,
  Undo2,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Hasil generate AI akan muncul di sini dan dapat langsung Anda sunting...',
}) => {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  const exec = (command: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, val);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const handleInput = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const toolbarButtons = [
    { label: 'Judul Utama', icon: Heading1, action: () => exec('formatBlock', 'H1') },
    { label: 'Subjudul', icon: Heading2, action: () => exec('formatBlock', 'H2') },
    { label: 'Tebal', icon: Bold, action: () => exec('bold') },
    { label: 'Miring', icon: Italic, action: () => exec('italic') },
    { label: 'Garis Bawah', icon: Underline, action: () => exec('underline') },
    { label: 'Daftar Poin', icon: List, action: () => exec('insertUnorderedList') },
    { label: 'Daftar Bernomor', icon: ListOrdered, action: () => exec('insertOrderedList') },
    { label: 'Urungkan', icon: Undo2, action: () => exec('undo') },
    { label: 'Ulangi', icon: Redo2, action: () => exec('redo') },
  ];

  return (
    <div className="border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
      <div
        role="toolbar"
        aria-label="Alat penyuntingan dokumen ajar"
        className="flex flex-wrap items-center gap-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700"
      >
        {toolbarButtons.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.label}
              type="button"
              onClick={btn.action}
              aria-label={btn.label}
              title={btn.label}
              className="min-h-[36px] min-w-[36px] px-2 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors flex items-center justify-center focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer"
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
      </div>

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={handleInput}
        data-placeholder={placeholder}
        aria-label="Editor isi dokumen administrasi ajar"
        className="edu-editor-content min-h-[380px] max-h-[600px] overflow-y-auto p-5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
      />
    </div>
  );
};
