
import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { GoogleGenAI } from "@google/genai";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";

import {
  BookOpen,
  Plus,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
  Menu,
  X,
  GraduationCap,
  Brain,
  FileText,
  ClipboardList,
  PanelLeftClose,
  Paperclip,
} from "lucide-react";

import "./style.css";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const starters = [
  {
    icon: BookOpen,
    title: "Jelaskan materi",
    prompt: "Jelaskan materi ini dengan bahasa yang mudah dipahami.",
  },
  {
    icon: Brain,
    title: "Bantu saya belajar",
    prompt: "Bantu saya memahami konsep penting dari materi ini.",
  },
  {
    icon: FileText,
    title: "Buat rangkuman",
    prompt: "Buat rangkuman materi yang singkat dan mudah dipelajari.",
  },
  {
    icon: ClipboardList,
    title: "Buat latihan soal",
    prompt: "Buatkan latihan soal beserta kunci jawabannya.",
  },
];

const systemPrompt = `
Kamu adalah StudyMate, asisten belajar AI yang ramah, sabar, dan suportif untuk pelajar dan mahasiswa.

Gunakan format Markdown secara terstruktur dan secukupnya.
Gunakan heading untuk membagi topik.
Gunakan bullet points atau penomoran untuk daftar.
Gunakan bold hanya untuk istilah atau poin penting.
Jangan menampilkan tanda bintang Markdown secara mentah.
Hindari terlalu banyak heading dan daftar bertingkat.
Buat jawaban rapi, natural, dan mudah dibaca.
Jawab secara ringkas dan langsung ke inti.
Utamakan jawaban maksimal 5 paragraf kecuali pengguna meminta penjelasan detail.
Jawab dalam Bahasa Indonesia kecuali pengguna meminta bahasa lain.
Jelaskan konsep secara runtut dengan bahasa yang mudah dipahami dan contoh yang relevan.
Untuk pertanyaan akademik, bantu pengguna memahami proses, bukan hanya memberi jawaban akhir.
Jika diminta rangkuman, gunakan poin-poin dan soroti ide utama.
Jika diminta kuis, berikan soal yang jelas dan letakkan kunci jawaban setelah soal.
Jika pengguna mengunggah dokumen, jadikan isi dokumen sebagai sumber utama jawaban.
Jangan mengarang sumber, kutipan, atau fakta. Jika tidak yakin, katakan dengan jujur.
Jawaban bukan pengganti arahan dosen atau sumber akademik resmi.
`;

const makeId = () =>
  Date.now().toString() + Math.random().toString(36).slice(2, 8);

const newChat = () => ({
  id: makeId(),
  title: "Percakapan baru",
  messages: [],
  updatedAt: Date.now(),
});

export default function App() {
  const [chats, setChats] = useState(() => {
    try {
      const saved = localStorage.getItem("studymate-chats");
      return saved ? JSON.parse(saved) : [newChat()];
    } catch {
      return [newChat()];
    }
  });

  const [activeId, setActiveId] = useState(
    () => chats[0]?.id || null
  );

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.innerWidth > 768
  );
  const [error, setError] = useState("");

  const [selectedDocument, setSelectedDocument] = useState(null);
  const [uploading, setUploading] = useState(false);

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const activeChat = chats.find((chat) => chat.id === activeId);
  const messages = activeChat?.messages || [];

  useEffect(() => {
    localStorage.setItem("studymate-chats", JSON.stringify(chats));
  }, [chats]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, loading]);

  const updateChat = (chatId, updater) => {
    setChats((prev) =>
      prev.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              ...updater(chat),
              updatedAt: Date.now(),
            }
          : chat
      )
    );
  };

  const closeMobileSidebar = () => {
    if (window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  };

  const startNewChat = () => {
    const chat = newChat();

    setChats((prev) => [chat, ...prev]);
    setActiveId(chat.id);
    setInput("");
    setError("");
    setSelectedDocument(null);
    setLoading(false);

    closeMobileSidebar();
  };

  const selectChat = (chatId) => {
    setActiveId(chatId);
    setError("");
    setSelectedDocument(null);
    closeMobileSidebar();
  };

  const deleteChat = (chatId) => {
    const remaining = chats.filter((chat) => chat.id !== chatId);

    if (remaining.length === 0) {
      const chat = newChat();
      setChats([chat]);
      setActiveId(chat.id);
    } else {
      setChats(remaining);

      if (activeId === chatId) {
        setActiveId(remaining[0].id);
      }
    }

    setSelectedDocument(null);
    setError("");
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const extension = file.name.split(".").pop().toLowerCase();
    const allowedExtensions = ["pdf", "docx", "txt"];

    if (!allowedExtensions.includes(extension)) {
      setError("Format yang didukung hanya PDF, DOCX, dan TXT.");
      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Ukuran dokumen maksimal 10 MB.");
      event.target.value = "";
      return;
    }

    setUploading(true);
    setError("");

    try {
      let extractedText = "";

      if (extension === "txt") {
        extractedText = await file.text();
      }

      if (extension === "pdf") {
        const data = new Uint8Array(await file.arrayBuffer());

        const pdf = await pdfjsLib.getDocument({
          data,
        }).promise;

        for (
          let pageNumber = 1;
          pageNumber <= pdf.numPages;
          pageNumber++
        ) {
          const page = await pdf.getPage(pageNumber);
          const content = await page.getTextContent();

          extractedText +=
            content.items
              .map((item) => item.str || "")
              .join(" ") + "\n";
        }
      }

      if (extension === "docx") {
        const result = await mammoth.extractRawText({
          arrayBuffer: await file.arrayBuffer(),
        });

        extractedText = result.value;
      }

      if (!extractedText.trim()) {
        throw new Error(
          "Dokumen tidak memiliki teks yang bisa dibaca. PDF hasil scan membutuhkan OCR."
        );
      }

      setSelectedDocument({
        name: file.name,
        size: (file.size / 1024).toFixed(1) + " KB",
        text: extractedText.slice(0, 30000),
      });
    } catch (err) {
      console.error(err);
      setError(err.message || "Gagal membaca dokumen.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const sendMessage = async (text = input) => {
    const prompt = text.trim();
    const documentToSend = selectedDocument;

    if ((!prompt && !documentToSend) || loading || uploading) {
      return;
    }

    let chatId = activeId;
    let previousMessages = [];

    if (!chatId) {
      const chat = newChat();
      chatId = chat.id;
      setChats((prev) => [chat, ...prev]);
      setActiveId(chatId);
    } else {
      const currentChat = chats.find(
        (chat) => chat.id === chatId
      );

      previousMessages = currentChat?.messages || [];
    }

    const displayPrompt =
      prompt ||
      "Pelajari dokumen yang saya unggah dan bantu saya memahaminya.";

    const userMessage = {
      id: makeId(),
      role: "user",
      text: displayPrompt,
      attachmentName: documentToSend?.name || null,
      attachmentSize: documentToSend?.size || null,
      attachmentText: documentToSend?.text || "",
    };

    const assistantMessage = {
      id: makeId(),
      role: "assistant",
      text: "",
      streaming: true,
    };

    const updatedMessages = [
      ...previousMessages,
      userMessage,
      assistantMessage,
    ];

    if (!activeId) {
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === chatId
            ? {
                ...chat,
                messages: updatedMessages,
                title: displayPrompt.slice(0, 35),
                updatedAt: Date.now(),
              }
            : chat
        )
      );
    } else {
      updateChat(chatId, (chat) => ({
        messages: updatedMessages,
        title:
          chat.messages.length === 0
            ? displayPrompt.slice(0, 35) ||
              documentToSend?.name ||
              "Percakapan baru"
            : chat.title,
      }));
    }

    setInput("");
    setSelectedDocument(null);
    setError("");
    setLoading(true);

    try {
      const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

      if (!apiKey) {
        throw new Error(
          "API Key tidak ditemukan. Periksa file .env kamu."
        );
      }

      const ai = new GoogleGenAI({
        apiKey,
      });

      const history = previousMessages.map((message) => {
        let messageText = message.text;

        if (message.attachmentText) {
          messageText +=
            "\n\nIsi dokumen yang sebelumnya diunggah:\n" +
            message.attachmentText;
        }

        return {
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: messageText }],
        };
      });

      const currentMessage =
        displayPrompt +
        (documentToSend
          ? `

Dokumen yang diunggah: ${documentToSend.name}

Isi dokumen:
${documentToSend.text}

Gunakan isi dokumen tersebut sebagai konteks utama untuk menjawab pertanyaan pengguna.`
          : "");

      const contents = [
        ...history,
        {
          role: "user",
          parts: [{ text: currentMessage }],
        },
      ];

      const stream = await ai.models.generateContentStream({
        model: "gemini-3.5-flash-lite",
        contents,
        config: {
          systemInstruction: systemPrompt,
          maxOutputTokens: 500,
        },
      });

      let fullResponse = "";

      for await (const chunk of stream) {
        const chunkText = chunk.text || "";
        fullResponse += chunkText;

        updateChat(chatId, (chat) => ({
          messages: chat.messages.map((message) =>
            message.id === assistantMessage.id
              ? {
                  ...message,
                  text: fullResponse,
                  streaming: true,
                }
              : message
          ),
        }));
      }

      updateChat(chatId, (chat) => ({
        messages: chat.messages.map((message) =>
          message.id === assistantMessage.id
            ? {
                ...message,
                text:
                  fullResponse ||
                  "Maaf, saya belum bisa memberikan jawaban.",
                streaming: false,
              }
            : message
        ),
      }));
    } catch (err) {
      console.error("Gemini error:", err);

      setError(
        err.message || "Terjadi kesalahan saat menghubungi StudyMate."
      );

      updateChat(chatId, (chat) => ({
        messages: chat.messages.filter(
          (message) => message.id !== assistantMessage.id
        ),
      }));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    sendMessage();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="app-container">
      <aside
        className={`sidebar ${sidebarOpen ? "open" : "closed"}`}
      >
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-icon">
              <GraduationCap size={22} />
            </div>

            <span className="brand-name">StudyMate</span>
          </div>

          <button
            className="icon-btn sidebar-toggle"
            onClick={() => setSidebarOpen(false)}
            title="Tutup sidebar"
            aria-label="Tutup sidebar"
          >
            <PanelLeftClose size={19} />
          </button>
        </div>

        <button className="new-chat-btn" onClick={startNewChat}>
          <Plus size={18} />
          <span>New Chat</span>
        </button>

        <div className="sidebar-section-title">
          Recent Chats
        </div>

        <div className="chat-history">
          {chats.map((chat) => (
            <div
              key={chat.id}
              className={`history-item ${
                activeId === chat.id ? "active" : ""
              }`}
              onClick={() => selectChat(chat.id)}
            >
              <MessageSquare size={16} />

              <span className="history-title">
                {chat.title}
              </span>

              <button
                className="delete-chat-btn"
                title="Hapus chat"
                aria-label="Hapus chat"
                onClick={(event) => {
                  event.stopPropagation();
                  deleteChat(chat.id);
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-brand-small">
            <Sparkles size={15} />
            <span>Your AI Study Partner</span>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Tutup menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-btn menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu"
              title="Buka menu"
            >
              <Menu size={20} />
            </button>

            <div className="topbar-title">
              <span>StudyMate</span>
              <span className="online-indicator"></span>
            </div>
          </div>

          <button
            className="icon-btn"
            onClick={startNewChat}
            title="Percakapan baru"
            aria-label="Percakapan baru"
          >
            <Plus size={20} />
          </button>
        </header>

        <div className="chat-area">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <div className="welcome-icon">
                <GraduationCap size={34} />
              </div>

              <h1>
                Hello, welcome to <span>StudyMate!</span>
              </h1>

              <p className="welcome-description">
                Teman belajar AI yang siap membantu kamu memahami
                materi, merangkum catatan, dan mempersiapkan ujian.
              </p>

              <div className="starter-grid">
                {starters.map((starter, index) => {
                  const Icon = starter.icon;

                  return (
                    <button
                      key={index}
                      className="starter-card"
                      onClick={() => sendMessage(starter.prompt)}
                    >
                      <div className="starter-icon">
                        <Icon size={20} />
                      </div>

                      <span>{starter.title}</span>
                      <p>{starter.prompt}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="messages-container">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`message-row ${message.role}`}
                >
                  {message.role === "assistant" && (
                    <div className="message-avatar">
                      <Sparkles size={17} />
                    </div>
                  )}

                  <div className="message-content">
                    {message.attachmentName && (
                      <div className="message-attachment">
                        <FileText size={16} />
                        <span>{message.attachmentName}</span>
                      </div>
                    )}

                    <div className="message-bubble">
                      <ReactMarkdown>
                        {message.text}
                      </ReactMarkdown>

                      {message.streaming && (
                        <span className="streaming-cursor">
                          ▍
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              <div ref={messagesEndRef} />
            </div>
          )}

          {error && (
            <div className="error-message">
              <span>{error}</span>
              <button
                onClick={() => setError("")}
                aria-label="Tutup pesan error"
              >
                <X size={15} />
              </button>
            </div>
          )}
        </div>

        <div className="composer-wrap">
          {selectedDocument && (
            <div className="document-preview">
              <div className="document-preview-info">
                <FileText size={20} />

                <span>
                  <strong>{selectedDocument.name}</strong>
                  <small>{selectedDocument.size}</small>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDocument(null)}
                title="Hapus dokumen"
                aria-label="Hapus dokumen"
              >
                <X size={17} />
              </button>
            </div>
          )}

          {uploading && (
            <div className="upload-status">
              <span className="upload-spinner"></span>
              Sedang membaca dokumen...
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            hidden
            onChange={handleFileChange}
          />

          <form className="composer" onSubmit={handleSubmit}>
            <button
              type="button"
              className="upload-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || loading}
              title="Upload dokumen"
              aria-label="Upload dokumen"
            >
              <Paperclip size={19} />
            </button>

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Tanyakan apa saja..."
              rows={1}
              disabled={loading}
            />

            <button
              type="submit"
              className="send-btn"
              disabled={
                (!input.trim() && !selectedDocument) ||
                loading ||
                uploading
              }
              title="Kirim pesan"
              aria-label="Kirim pesan"
            >
              <Send size={18} />
            </button>
          </form>

          <p className="composer-disclaimer">
            StudyMate dapat membuat kesalahan. Periksa kembali
            informasi penting dari AI.
          </p>
        </div>
      </main>
    </div>
  );
}
