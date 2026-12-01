const { useState, useEffect, useRef } = React;
    const motion = window.Motion?.motion || window.FramerMotion?.motion || {
      div: (props) => <div {...props} />,
      button: (props) => <button {...props} />,
      span: (props) => <span {...props} />
    };
    const AnimatePresence = window.Motion?.AnimatePresence || window.FramerMotion?.AnimatePresence || (({ children }) => <>{children}</>);

    // Unified 1.5px Stroke Precision Icon System
    const Icons = {
      Transceiver: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 16.5a5 5 0 017 0M5.5 13.5a9.2 9.2 0 0113 0M2.5 10.5a13.5 13.5 0 0119 0" />
          <circle cx="12" cy="19.5" r="1.25" fill="currentColor" stroke="none" />
        </svg>
      ),
      Drive: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path strokeLinecap="round" d="M3 14h18" />
          <circle cx="16.5" cy="17" r="1" fill="currentColor" stroke="none" />
          <path strokeLinecap="round" d="M7 17h4" />
        </svg>
      ),
      Folder: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5A2.5 2.5 0 015.5 5h3.8a2 2 0 011.56.75l1.28 1.5a2 2 0 001.56.75H18.5A2.5 2.5 0 0121 10.5v6A2.5 2.5 0 0118.5 19h-13A2.5 2.5 0 013 16.5v-9z" />
        </svg>
      ),
      File: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 3.75h6.5L18.25 8.5V19A1.75 1.75 0 0116.5 20.75h-9.5A1.75 1.75 0 015.25 19V5.5A1.75 1.75 0 017 3.75z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 3.75V8.5h4.75" />
        </svg>
      ),
      Power: ({ className = "w-7 h-7" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" d="M12 3.5v8" />
          <path strokeLinecap="round" d="M17.2 6.8a7.5 7.5 0 11-10.4 0" />
        </svg>
      ),
      Copy: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 15H4.75A1.75 1.75 0 013 13.25v-8.5A1.75 1.75 0 014.75 3h8.5A1.75 1.75 0 0115 4.75V5" />
        </svg>
      ),
      Check: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      ),
      QrCode: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2" />
          <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2" />
          <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2" />
          <path strokeLinecap="round" d="M14 14h2.5v2.5H14zM19 14h1.5M14 19h2.5M19 17.5V20.5h-1.5" />
        </svg>
      ),
      Settings: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="9" cy="6" r="2" fill="#12141A" />
          <circle cx="15" cy="12" r="2" fill="#12141A" />
          <circle cx="10" cy="18" r="2" fill="#12141A" />
        </svg>
      ),
      Terminal: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 9.5l3 2.5-3 2.5M12.5 14.5h4" />
        </svg>
      ),
      Download: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v11m0 0l-4-4m4 4l4-4M4 17.5v1A2.5 2.5 0 006.5 21h11a2.5 2.5 0 002.5-2.5v-1" />
        </svg>
      ),
      Upload: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 15V4m0 0L8 8m4-4l4 4M4 17.5v1A2.5 2.5 0 006.5 21h11a2.5 2.5 0 002.5-2.5v-1" />
        </svg>
      ),
      Trash: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 7h15M9.5 7V4.75a.75.75 0 01.75-.75h3.5a.75.75 0 01.75.75V7m2 0l-.8 11.4a1.75 1.75 0 01-1.74 1.6H8.04a1.75 1.75 0 01-1.74-1.6L5.5 7" />
        </svg>
      ),
      Refresh: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 12a8 8 0 0113.86-5.46L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 01-13.86 5.46L4 15.5M4 20v-4.5h4.5" />
        </svg>
      ),
      Layers: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l9 4.5-9 4.5-9-4.5L12 3z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" />
        </svg>
      ),
      ArrowUp: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5m0 0l-5.5 5.5M12 5l5.5 5.5" />
        </svg>
      ),
      ChevronRight: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" />
        </svg>
      ),
      Laptop: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <rect x="4" y="5" width="16" height="11" rx="2" />
          <path strokeLinecap="round" d="M2 19h20" />
        </svg>
      ),
      Phone: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
          <path strokeLinecap="round" d="M11 18h2" />
        </svg>
      ),
      Home: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 19v-8.5z" />
        </svg>
      ),
      Pin: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 14v7m-4-7h8l-1-6 1.5-2.5h-9L9 8l-1 6z" />
        </svg>
      ),
      Image: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
          <circle cx="8.5" cy="9.5" r="1.25" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16.5l5-4.5 3.5 3 3-2.5 5 4" />
        </svg>
      ),
      Close: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
        </svg>
      )
    };

    const ShortcutIcon = ({ type }) => {
      if (type === 'download') return <Icons.Download className="w-3.5 h-3.5" />;
      if (type === 'desktop') return <Icons.Laptop className="w-3.5 h-3.5" />;
      if (type === 'document') return <Icons.File className="w-3.5 h-3.5" />;
      if (type === 'image') return <Icons.Image className="w-3.5 h-3.5" />;
      return <Icons.Home className="w-3.5 h-3.5" />;
    };

    function App() {
      const [status, setStatus] = useState(null);
      const [loading, setLoading] = useState(true);
      const [activeTab, setActiveTab] = useState('hub');
      const [copiedKey, setCopiedKey] = useState('');
      const [selectedIp, setSelectedIp] = useState('');
      const [qrModalOpen, setQrModalOpen] = useState(false);
      const [qrType, setQrType] = useState('web');
      const [logs, setLogs] = useState([]);
      const [files, setFiles] = useState([]);
      const [filesLoading, setFilesLoading] = useState(false);
      const [currentPath, setCurrentPath] = useState('DRIVES');
      const [parentPath, setParentPath] = useState(null);
      const [isDrivesView, setIsDrivesView] = useState(true);
      const [drivesList, setDrivesList] = useState([]);
      const [shortcutsList, setShortcutsList] = useState([]);
      const [activeFtpRoot, setActiveFtpRoot] = useState('');
      const [uploadState, setUploadState] = useState(null);
      const [peers, setPeers] = useState([]);
      const [isDragging, setIsDragging] = useState(false);
      const [toast, setToast] = useState(null);
      const xhrRef = useRef(null);
      const [settings, setSettings] = useState({
        port: 2121,
        user: 'admin',
        password: 'password123',
        anonymous: true,
        readOnly: false,
        rootDir: ''
      });

      const logContainerRef = useRef(null);

      const showToast = (message, tone = 'info') => {
        setToast({ message, tone, id: Date.now() });
        setTimeout(() => {
          setToast(prev => (prev && Date.now() - prev.id >= 2900 ? null : prev));
        }, 3000);
      };

      const fetchStatus = async () => {
        try {
          const res = await fetch('/api/status');
          const data = await res.json();
          setStatus(data);
          if (data.rootDir) setActiveFtpRoot(data.rootDir);
          if (data.ips && data.ips.length > 0) {
            setSelectedIp(prev => {
              if (prev && data.ips.some(i => i.address === prev)) return prev;
              return data.ips[0].address;
            });
          } else {
            setSelectedIp('');
          }
          setSettings({
            port: data.port,
            user: data.user,
            password: '••••••••',
            anonymous: data.anonymous,
            readOnly: data.readOnly,
            rootDir: data.rootDir
          });
          setLoading(false);
          try {
            const pRes = await fetch('/api/peers');
            if (pRes.ok) {
              const pData = await pRes.json();
              if (Array.isArray(pData.peers)) setPeers(pData.peers);
            }
          } catch (_) {}
        } catch (err) {
          console.error('Failed to fetch status:', err);
          setLoading(false);
        }
      };

      const fetchFiles = async (targetDir) => {
        setFilesLoading(true);
        try {
          const dir = targetDir !== undefined ? targetDir : currentPath;
          const q = dir && dir !== 'DRIVES' ? `?path=${encodeURIComponent(dir)}` : '';
          const res = await fetch(`/api/files${q}`);
          const data = await res.json();
          if (data.files) {
            setFiles(data.files);
            setCurrentPath(data.currentDir);
            setParentPath(data.parentDir);
            setIsDrivesView(Boolean(data.isDrivesView));
            if (data.drives) setDrivesList(data.drives);
            if (data.shortcuts) setShortcutsList(data.shortcuts);
            if (data.ftpRoot) setActiveFtpRoot(data.ftpRoot);
          }
        } catch (err) {
          showToast('Unable to read directory contents.', 'error');
        } finally {
          setFilesLoading(false);
        }
      };

      const setAsFtpRoot = async (dirToMount) => {
        if (!dirToMount || dirToMount === 'DRIVES') return;
        try {
          const res = await fetch('/api/set-ftp-root', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rootDir: dirToMount })
          });
          const data = await res.json();
          if (data.success) {
            setActiveFtpRoot(data.rootDir);
            showToast(`Default folder pinned: ${data.rootDir}`, 'success');
            fetchStatus();
          } else {
            showToast(data.error || 'Could not update folder.', 'error');
          }
        } catch (e) {
          showToast(e.message, 'error');
        }
      };

      useEffect(() => {
        fetchStatus();
        const statusTimer = setInterval(fetchStatus, 5000);
        const sse = new EventSource('/api/events');

        sse.addEventListener('status', (e) => {
          const data = JSON.parse(e.data);
          setStatus(prev => prev ? ({ ...prev, isRunning: data.running }) : null);
        });

        sse.addEventListener('log', (e) => {
          const data = JSON.parse(e.data);
          setLogs(prev => [...prev.slice(-99), data]);
        });

        sse.addEventListener('stats', (e) => {
          const data = JSON.parse(e.data);
          setStatus(prev => prev ? ({ ...prev, bytesDownloaded: data.downloaded, bytesUploaded: data.uploaded }) : null);
        });

        sse.addEventListener('client:connected', () => fetchStatus());
        sse.addEventListener('client:disconnected', () => fetchStatus());

        return () => {
          clearInterval(statusTimer);
          sse.close();
        };
      }, []);

      useEffect(() => {
        if (logContainerRef.current) {
          logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
        }
      }, [logs]);

      useEffect(() => {
        if (activeTab === 'files') {
          fetchFiles();
        }
      }, [activeTab]);

      const toggleServer = async () => {
        if (!status) return;
        const endpoint = status.isRunning ? '/api/stop' : '/api/start';
        try {
          const res = await fetch(endpoint, { method: 'POST' });
          const data = await res.json();
          if (data.status) {
            setStatus(data.status);
            showToast(data.status.isRunning ? 'Server started and listening' : 'Server stopped', 'success');
          }
        } catch (err) {
          showToast('Error toggling server: ' + err.message, 'error');
        }
      };

      const saveSettings = async (e) => {
        e.preventDefault();
        try {
          const payload = { ...settings };
          if (payload.password === '••••••••') delete payload.password;
          const res = await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (data.success) {
            showToast('Configuration saved and applied', 'success');
            fetchStatus();
          } else {
            showToast(data.error || 'Could not save configuration', 'error');
          }
        } catch (err) {
          showToast('Failed to save settings: ' + err.message, 'error');
        }
      };

      const copyText = (text, key) => {
        navigator.clipboard.writeText(text);
        setCopiedKey(key);
        showToast('Copied address to clipboard', 'success');
        setTimeout(() => setCopiedKey(''), 2000);
      };

      const startUploadFile = (file, explicitDir) => {
        if (!file) return;
        const targetDir = explicitDir || ((currentPath && currentPath !== 'DRIVES') ? currentPath : (shortcutsList.find(s => s.name === 'Downloads')?.path || ''));
        const startTime = Date.now();
        let lastTime = startTime;
        let lastLoaded = 0;
        let speedSamples = [];

        setUploadState({
          fileName: file.name,
          percent: 0,
          loaded: 0,
          total: file.size,
          speedStr: '0 B/s',
          etaStr: 'Calculating',
          destDir: targetDir || 'Default folder',
          status: 'uploading',
          error: null
        });

        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const now = Date.now();
            const timeDiff = (now - lastTime) / 1000;

            let currentSpeed = 0;
            if (timeDiff >= 0.25) {
              const loadedDiff = event.loaded - lastLoaded;
              const instantSpeed = loadedDiff / timeDiff;
              speedSamples.push(instantSpeed);
              if (speedSamples.length > 5) speedSamples.shift();

              const avgSpeed = speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length;
              lastTime = now;
              lastLoaded = event.loaded;
              currentSpeed = avgSpeed;
            } else if (speedSamples.length > 0) {
              currentSpeed = speedSamples[speedSamples.length - 1];
            } else {
              const totalElapsed = (now - startTime) / 1000;
              currentSpeed = totalElapsed > 0 ? event.loaded / totalElapsed : 0;
            }

            const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
            const remainingBytes = event.total - event.loaded;
            const etaSeconds = currentSpeed > 0 ? Math.round(remainingBytes / currentSpeed) : 0;
            const etaStr = etaSeconds > 60
              ? `${Math.floor(etaSeconds / 60)}m ${etaSeconds % 60}s left`
              : `${etaSeconds}s left`;

            setUploadState(prev => prev ? ({
              ...prev,
              percent,
              loaded: event.loaded,
              total: event.total,
              speedStr: formatBytes(currentSpeed) + '/s',
              etaStr: percent >= 100 ? 'Finalizing' : etaStr
            }) : null);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            setUploadState(prev => prev ? ({
              ...prev,
              percent: 100,
              speedStr: 'Complete',
              etaStr: 'Done',
              status: 'completed'
            }) : null);
            fetchFiles(targetDir || currentPath);
            fetchStatus();
            setTimeout(() => {
              setUploadState(null);
            }, 3200);
          } else {
            let errMsg = 'Upload failed';
            try {
              const res = JSON.parse(xhr.responseText);
              if (res.error) errMsg = res.error;
            } catch (err) {}
            setUploadState(prev => prev ? ({
              ...prev,
              status: 'error',
              error: errMsg
            }) : null);
          }
        };

        xhr.onerror = () => {
          setUploadState(prev => prev ? ({
            ...prev,
            status: 'error',
            error: 'Connection interrupted during transfer.'
          }) : null);
        };

        xhr.open('POST', `/api/upload?dir=${encodeURIComponent(targetDir)}&name=${encodeURIComponent(file.name)}`);
        xhr.send(file);
      };

      const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        startUploadFile(file);
        e.target.value = '';
      };

      const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        if (uploadState?.status === 'uploading') return;
        const file = e.dataTransfer?.files?.[0];
        if (file) {
          startUploadFile(file);
        }
      };

      const cancelUpload = () => {
        if (xhrRef.current) {
          xhrRef.current.abort();
          xhrRef.current = null;
        }
        setUploadState(null);
        showToast('Upload cancelled', 'info');
      };

      const deleteFile = async (filePath, fileName) => {
        if (!confirm(`Delete "${fileName || filePath}"?`)) return;
        try {
          const res = await fetch(`/api/delete?file=${encodeURIComponent(filePath)}`, { method: 'DELETE' });
          if (res.ok) {
            fetchFiles(currentPath);
            showToast(`Removed ${fileName || 'item'}`, 'success');
          } else {
            showToast('Could not remove item', 'error');
          }
        } catch (err) {
          showToast('Delete failed: ' + err.message, 'error');
        }
      };

      const formatBytes = (bytes) => {
        if (!bytes || bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
      };

      const primaryUrl = `ftp://${selectedIp || '127.0.0.1'}:${status?.port || 2121}`;
      const webUrl = `http://${selectedIp || '127.0.0.1'}:${status?.webPort || 8080}`;
      const qrTargetUrl = qrType === 'web' ? webUrl : primaryUrl;

      const navItems = [
        { id: 'hub', label: 'Server Hub', icon: Icons.Transceiver },
        { id: 'files', label: 'Files & Drives', icon: Icons.Folder },
        { id: 'logs', label: 'Activity Logs', icon: Icons.Terminal },
        { id: 'settings', label: 'Configuration', icon: Icons.Settings },
        { id: 'mobile', label: 'Architecture', icon: Icons.Layers },
      ];

      return (
        <div className="min-h-screen flex flex-col bg-[#090A0D] text-[#F4F5F7]">
          {/* Precision Top Instrument Bar */}
          <header className="sticky top-0 z-40 border-b border-[#1E222D] bg-[#090A0D]/85 backdrop-blur-xl">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bay-surface flex items-center justify-center text-[#4D8EFF] flex-shrink-0">
                  <Icons.Transceiver className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-[15px] sm:text-base font-bold tracking-tight text-[#F4F5F7] truncate">
                      MatrixWifi-Server
                    </h1>
                    <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#171A22] text-[#9BA3B4] border border-[#262B38]">
                      v2.0
                    </span>
                  </div>
                  <p className="text-xs text-[#7F8799] hidden sm:block truncate">
                    Local wireless drive bridge and FTP console
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <div className="hidden md:flex items-center gap-2 recessed-well px-3 py-1.5 rounded-xl text-xs">
                  <span className="text-[#7F8799]">Network</span>
                  <select
                    value={selectedIp}
                    onChange={(e) => setSelectedIp(e.target.value)}
                    className="bg-transparent text-[#F4F5F7] font-mono text-xs focus:outline-none cursor-pointer"
                  >
                    {status?.ips?.map((ip, idx) => (
                      <option key={idx} value={ip.address} className="bg-[#12141A] text-[#F4F5F7]">
                        {ip.name}: {ip.address}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bay-surface">
                  <span className={`w-2 h-2 rounded-full ${
                    status?.isRunning
                      ? 'bg-[#28D17C] shadow-[0_0_8px_rgba(40,209,124,0.8)]'
                      : 'bg-[#EF4444]'
                  }`} />
                  <span className="text-xs font-medium text-[#D1D6E0]">
                    {status?.isRunning ? 'Online' : 'Standby'}
                  </span>
                </div>
              </div>
            </div>

            {/* Segmented Tab Strip */}
            <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-3 pt-1">
              <nav className="inline-flex max-w-full overflow-x-auto custom-scrollbar p-1 rounded-xl recessed-well gap-1">
                {navItems.map(tab => {
                  const TabIcon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-medium transition-colors whitespace-nowrap z-10 ${
                        active ? 'text-[#F4F5F7]' : 'text-[#7F8799] hover:text-[#CBD2DF]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="activeNavPill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bay-surface -z-10"
                        />
                      )}
                      <TabIcon className={`w-3.5 h-3.5 ${active ? 'text-[#4D8EFF]' : ''}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
            {/* TAB 1: SERVER HUB */}
            {activeTab === 'hub' && (
              <div className="space-y-6">
                {/* Signature Hero Transceiver Console */}
                <section className="relative overflow-hidden rounded-3xl panel-surface p-6 sm:p-10">
                  <div
                    className="pointer-events-none absolute -top-32 right-0 w-96 h-96 rounded-full opacity-20 blur-3xl"
                    style={{ background: status?.isRunning ? 'radial-gradient(circle, #4D8EFF 0%, transparent 70%)' : 'radial-gradient(circle, #3B4254 0%, transparent 70%)' }}
                  />

                  <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                    {/* Left: Endpoint Readout & Controls */}
                    <div className="lg:col-span-7 space-y-6">
                      <div className="space-y-2.5">
                        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md recessed-well text-xs text-[#9BA3B4]">
                          <span className={`w-1.5 h-1.5 rounded-full ${status?.isRunning ? 'bg-[#28D17C]' : 'bg-[#6B7280]'}`} />
                          <span>RFC 959 passive engine · Multi-drive active</span>
                        </div>
                        <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#F4F5F7] leading-tight">
                          {status?.isRunning ? 'Ready for wireless file transfer' : 'Transceiver is in standby'}
                        </h2>
                        <p className="text-sm text-[#8E95A5] max-w-xl leading-relaxed">
                          Browse all computer drives from your phone browser or mount this machine directly inside File Explorer over local Wi-Fi.
                        </p>
                      </div>

                      {/* Two Tactile Endpoint Wells */}
                      <div className="space-y-2.5">
                        {/* FTP Address */}
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 pl-4 rounded-2xl recessed-well">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="text-xs font-medium text-[#7F8799] w-20 whitespace-nowrap flex-shrink-0">FTP host</span>
                            <span className="font-mono text-xs sm:text-sm text-[#F4F5F7] select-all truncate">
                              {primaryUrl}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => copyText(primaryUrl, 'ftp')}
                              className="px-3 py-1.5 rounded-xl bay-surface hover:border-[#3A4154] text-xs font-medium text-[#E5E7EB] flex items-center gap-1.5 transition-colors"
                            >
                              {copiedKey === 'ftp' ? <Icons.Check className="w-3.5 h-3.5 text-[#28D17C]" /> : <Icons.Copy className="w-3.5 h-3.5 text-[#8E95A5]" />}
                              <span>{copiedKey === 'ftp' ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              onClick={() => { setQrType('ftp'); setQrModalOpen(true); }}
                              className="px-3 py-1.5 rounded-xl bay-surface hover:border-[#3A4154] text-xs font-medium text-[#E5E7EB] flex items-center gap-1.5 transition-colors"
                            >
                              <Icons.QrCode className="w-3.5 h-3.5 text-[#4D8EFF]" />
                              <span>QR</span>
                            </button>
                          </div>
                        </div>

                        {/* Phone Browser Address */}
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 pl-4 rounded-2xl recessed-well">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="text-xs font-medium text-[#7F8799] w-20 whitespace-nowrap flex-shrink-0">Phone web</span>
                            <a
                              href={webUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-xs sm:text-sm text-[#6DA2FF] hover:text-[#93BCFF] truncate transition-colors"
                            >
                              {webUrl}
                            </a>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => copyText(webUrl, 'web')}
                              className="px-3 py-1.5 rounded-xl bay-surface hover:border-[#3A4154] text-xs font-medium text-[#E5E7EB] flex items-center gap-1.5 transition-colors"
                            >
                              {copiedKey === 'web' ? <Icons.Check className="w-3.5 h-3.5 text-[#28D17C]" /> : <Icons.Copy className="w-3.5 h-3.5 text-[#8E95A5]" />}
                              <span>{copiedKey === 'web' ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              onClick={() => { setQrType('web'); setQrModalOpen(true); }}
                              className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-white text-xs font-semibold text-[#090A0D] flex items-center gap-1.5 transition-colors"
                            >
                              <Icons.QrCode className="w-3.5 h-3.5" />
                              <span>Scan Phone</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Spec Strip */}
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs text-[#7F8799]">
                        <div className="flex items-center gap-2">
                          <span>Port</span>
                          <span className="font-mono text-[#D1D6E0] tabular-nums">{status?.port || 2121}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span>Access</span>
                          <span className="text-[#D1D6E0]">{status?.anonymous ? 'Anonymous open' : 'Password required'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span>Permissions</span>
                          <span className="text-[#D1D6E0]">{status?.readOnly ? 'Read only' : 'Read and write'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span>Drives</span>
                          <span className="font-mono text-[#D1D6E0]">{status?.drives?.join(', ') || 'C'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Hardware Transceiver Power Core */}
                    <div className="lg:col-span-5 flex flex-col items-center justify-center py-2">
                      <div className="relative w-56 h-56 flex items-center justify-center">
                        {/* Outer calibrated bezel */}
                        <div className="absolute inset-0 rounded-full border border-[#222632] bg-[#0D0E13]/80" />
                        <div className="absolute inset-5 rounded-full border border-dashed border-[#272C3A]" />

                        {status?.isRunning && (
                          <>
                            <div className="absolute inset-4 rounded-full border border-[#4D8EFF]/35 rf-pulse-ring" />
                            <div className="absolute inset-4 rounded-full border border-[#4D8EFF]/20 rf-pulse-ring" style={{ animationDelay: '1.6s' }} />
                          </>
                        )}

                        <motion.button
                          whileTap={{ scale: 0.94 }}
                          transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                          onClick={toggleServer}
                          className={`relative z-10 w-32 h-32 rounded-full flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                            status?.isRunning
                              ? 'bg-[#171A22] border-[#4D8EFF]/50 text-[#F4F5F7] shadow-[0_0_40px_-8px_rgba(77,142,255,0.45),inset_0_1px_1px_rgba(255,255,255,0.08)] hover:border-[#4D8EFF]'
                              : 'bg-[#13151B] border-[#2A2F3D] text-[#9BA3B4] shadow-[inset_0_1px_1px_rgba(255,255,255,0.04)] hover:text-[#F4F5F7] hover:border-[#3C4356]'
                          }`}
                        >
                          <Icons.Power className={`w-7 h-7 ${status?.isRunning ? 'text-[#4D8EFF]' : 'text-[#8E95A5]'}`} />
                          <span className="text-xs font-semibold tracking-wide">
                            {status?.isRunning ? 'Stop server' : 'Start server'}
                          </span>
                        </motion.button>
                      </div>
                      <button
                        onClick={() => setActiveTab('files')}
                        className="mt-4 text-xs font-medium text-[#6DA2FF] hover:text-[#93BCFF] transition-colors"
                      >
                        Open local file browser
                      </button>
                    </div>
                  </div>
                </section>

                {/* Live Telemetry Strip (Asymmetric clean metrics) */}
                <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-5 rounded-2xl panel-surface flex items-start justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#7F8799]">Connected clients</p>
                      <p className="text-3xl font-bold tracking-tight text-[#F4F5F7] mt-1.5 tabular-nums">
                        {status?.activeClients?.length || 0}
                      </p>
                      <p className="text-xs text-[#6B7280] mt-1">
                        {status?.activeClients?.length ? 'Active FTP sessions' : 'Waiting for connection'}
                      </p>
                    </div>
                    <span className={`w-2 h-2 rounded-full mt-1 ${status?.activeClients?.length ? 'bg-[#28D17C]' : 'bg-[#2E3444]'}`} />
                  </div>

                  <div className="p-5 rounded-2xl panel-surface flex items-start justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#7F8799]">Received by server</p>
                      <p className="text-3xl font-bold tracking-tight text-[#F4F5F7] mt-1.5 tabular-nums">
                        {formatBytes(status?.bytesUploaded || 0)}
                      </p>
                      <p className="text-xs text-[#6B7280] mt-1">Incoming uploads</p>
                    </div>
                    <div className="p-2 rounded-xl recessed-well text-[#4D8EFF]">
                      <Icons.Upload className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl panel-surface flex items-start justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#7F8799]">Sent from server</p>
                      <p className="text-3xl font-bold tracking-tight text-[#F4F5F7] mt-1.5 tabular-nums">
                        {formatBytes(status?.bytesDownloaded || 0)}
                      </p>
                      <p className="text-xs text-[#6B7280] mt-1">Outgoing downloads</p>
                    </div>
                    <div className="p-2 rounded-xl recessed-well text-[#28D17C]">
                      <Icons.Download className="w-4 h-4" />
                    </div>
                  </div>
                </section>

                {/* Connection Instructions */}
                <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-6 rounded-2xl panel-surface space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bay-surface flex items-center justify-center text-[#9BA3B4]">
                        <Icons.Laptop className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[#F4F5F7]">Connect from another computer</h3>
                        <p className="text-xs text-[#7F8799]">Mount in Windows File Explorer or Finder</p>
                      </div>
                    </div>
                    <ol className="space-y-2.5 text-xs text-[#9BA3B4] leading-relaxed">
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">1.</span>
                        <span>Open Windows File Explorer with <kbd className="px-1.5 py-0.5 rounded bg-[#181B23] border border-[#272C3A] text-[#E5E7EB] font-mono">Win + E</kbd>.</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">2.</span>
                        <span>Enter <code className="font-mono text-[#F4F5F7] bg-[#0B0C10] px-1.5 py-0.5 rounded border border-[#1E222D]">{primaryUrl}</code> in the address bar.</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">3.</span>
                        <span>Drives <span className="font-mono text-[#D1D6E0]">{status?.drives?.join(', ') || 'C'}</span> appear as folders for drag-and-drop transfer.</span>
                      </li>
                    </ol>
                  </div>

                  <div className="p-6 rounded-2xl panel-surface space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bay-surface flex items-center justify-center text-[#4D8EFF]">
                        <Icons.Phone className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[#F4F5F7]">Connect from your phone</h3>
                        <p className="text-xs text-[#7F8799]">Instant browser access or native FTP app</p>
                      </div>
                    </div>
                    <ol className="space-y-2.5 text-xs text-[#9BA3B4] leading-relaxed">
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">1.</span>
                        <span>Join the same Wi-Fi network and <button onClick={() => { setQrType('web'); setQrModalOpen(true); }} className="text-[#6DA2FF] hover:underline font-medium">scan the QR code</button> to open the web drive explorer.</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">2.</span>
                        <span>Tap any drive or shortcut such as Downloads, then choose Upload here.</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">3.</span>
                        <span>In Solid Explorer or Cx File Explorer, add host <span className="font-mono text-[#F4F5F7]">{selectedIp}</span> on port <span className="font-mono text-[#F4F5F7]">{status?.port}</span>.</span>
                      </li>
                    </ol>
                  </div>
                </section>

                {/* Active Connected Sessions */}
                {status?.activeClients && status.activeClients.length > 0 && (
                  <section className="p-6 rounded-2xl panel-surface">
                    <h3 className="text-sm font-semibold text-[#F4F5F7] mb-4">Active FTP sessions</h3>
                    <div className="divide-y divide-[#1E222D]">
                      {status.activeClients.map((client, idx) => (
                        <div key={idx} className="py-3 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <span className="w-7 h-7 rounded-lg recessed-well flex items-center justify-center font-mono text-xs text-[#9BA3B4]">
                              {idx + 1}
                            </span>
                            <div>
                              <div className="font-mono text-xs sm:text-sm text-[#F4F5F7]">{client.remoteAddress}</div>
                              <div className="text-xs text-[#7F8799]">
                                User {client.user} · Path {client.currentDir || '/'}
                              </div>
                            </div>
                          </div>
                          <span className="text-xs px-2.5 py-1 rounded-full bay-surface text-[#28D17C] font-medium">
                            Connected
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Nearby MatrixWifi Devices (Mobile-to-Mobile NSD Discovery) */}
                {peers && peers.length > 0 && (
                  <section className="p-6 rounded-2xl panel-surface">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-[#F4F5F7]">Nearby MatrixWifi phones</h3>
                        <p className="text-xs text-[#7F8799]">Discovered automatically on your Wi-Fi or hotspot</p>
                      </div>
                      <span className="text-xs font-mono text-[#28D17C] px-2.5 py-1 rounded-lg recessed-well">
                        {peers.length} found
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {peers.map((peer, idx) => (
                        <div key={idx} className="p-4 rounded-xl bay-surface flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg recessed-well flex items-center justify-center text-[#4D8EFF] flex-shrink-0">
                              <Icons.Phone className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#F4F5F7] truncate">{peer.name}</div>
                              <div className="text-xs font-mono text-[#7F8799] truncate">{peer.host}:{peer.port}</div>
                            </div>
                          </div>
                          <a
                            href={peer.webUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-[#4D8EFF] hover:bg-[#629BFF] text-xs font-semibold text-white whitespace-nowrap transition-colors"
                          >
                            Open phone
                          </a>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* TAB 2: FILES & DRIVES */}
            {activeTab === 'files' && (
              <div
                className="space-y-4 relative"
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                {/* Drop overlay */}
                {isDragging && (
                  <div className="fixed inset-4 z-50 rounded-3xl border-2 border-dashed border-[#4D8EFF] bg-[#090A0D]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-2 pointer-events-none">
                    <div className="w-12 h-12 rounded-2xl bay-surface flex items-center justify-center text-[#4D8EFF]">
                      <Icons.Upload className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-semibold text-[#F4F5F7]">
                      Drop file to upload into {currentPath === 'DRIVES' ? 'Downloads' : currentPath}
                    </p>
                  </div>
                )}

                {/* Quick Drives & Folder Shortcuts */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => fetchFiles('DRIVES')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
                      currentPath === 'DRIVES'
                        ? 'bg-[#F4F5F7] text-[#090A0D] font-semibold'
                        : 'bay-surface text-[#9BA3B4] hover:text-[#F4F5F7]'
                    }`}
                  >
                    <Icons.Drive className="w-3.5 h-3.5" />
                    <span>All drives</span>
                  </button>

                  {drivesList.map((d, i) => (
                    <button
                      key={i}
                      onClick={() => fetchFiles(d.path)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        (currentPath.startsWith(d.path) || currentPath.startsWith(d.name))
                          ? 'bg-[#4D8EFF]/15 text-[#6DA2FF] border border-[#4D8EFF]/40'
                          : 'bay-surface text-[#9BA3B4] hover:text-[#F4F5F7]'
                      }`}
                    >
                      <span className="font-mono font-semibold">{d.name}</span>
                      <span>{d.name.endsWith(':') ? 'Drive' : 'Storage'}</span>
                    </button>
                  ))}

                  <div className="h-4 w-px bg-[#232733] mx-1 flex-shrink-0" />

                  {shortcutsList.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => fetchFiles(s.path)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        currentPath === s.path
                          ? 'bg-[#4D8EFF]/15 text-[#6DA2FF] border border-[#4D8EFF]/40'
                          : 'bay-surface text-[#8E95A5] hover:text-[#F4F5F7]'
                      }`}
                    >
                      <ShortcutIcon type={s.icon} />
                      <span>{s.name}</span>
                    </button>
                  ))}
                </div>

                {/* Location Breadcrumb & Action Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl panel-surface">
                  <div className="flex items-center gap-1 text-xs overflow-x-auto custom-scrollbar py-0.5 min-w-0">
                    <span className="text-[#6B7280] font-medium mr-1.5 flex-shrink-0">Location</span>
                    <button
                      onClick={() => fetchFiles('DRIVES')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap ${
                        currentPath === 'DRIVES'
                          ? 'bg-[#1D2230] text-[#F4F5F7] border border-[#2E3548]'
                          : 'text-[#8E95A5] hover:text-[#F4F5F7] hover:bg-[#171A22]'
                      }`}
                    >
                      Drives
                    </button>

                    {currentPath && currentPath !== 'DRIVES' && currentPath.split(/[\/\\]/).filter(Boolean).map((part, idx, arr) => {
                      const slicePath = arr[0].endsWith(':')
                        ? (idx === 0 ? arr[0] + '\\' : arr.slice(0, idx + 1).join('\\'))
                        : '/' + arr.slice(0, idx + 1).join('/');
                      const isLast = idx === arr.length - 1;

                      return (
                        <React.Fragment key={idx}>
                          <span className="text-[#454B5C] select-none">/</span>
                          <button
                            onClick={() => !isLast && fetchFiles(slicePath)}
                            className={`px-2 py-1 rounded-lg font-mono transition-colors whitespace-nowrap ${
                              isLast
                                ? 'bg-[#1D2230] text-[#6DA2FF] font-semibold border border-[#2D364D]'
                                : 'text-[#9BA3B4] hover:text-[#F4F5F7] hover:bg-[#171A22]'
                            }`}
                          >
                            {part}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {currentPath && currentPath !== 'DRIVES' && (
                      <button
                        onClick={() => setAsFtpRoot(currentPath)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-xl flex items-center gap-1.5 transition-colors ${
                          activeFtpRoot === currentPath
                            ? 'bg-[#28D17C]/15 text-[#34DF8A] border border-[#28D17C]/40'
                            : 'bay-surface text-[#CBD2DF] hover:border-[#3A4154]'
                        }`}
                        title="Pin this folder as default FTP startup root"
                      >
                        <Icons.Pin className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{activeFtpRoot === currentPath ? 'Pinned root' : 'Pin folder'}</span>
                      </button>
                    )}

                    <button
                      onClick={() => fetchFiles(currentPath)}
                      className="p-2 rounded-xl bay-surface hover:border-[#3A4154] text-[#9BA3B4] hover:text-[#F4F5F7] transition-colors"
                      title="Refresh directory"
                    >
                      <Icons.Refresh className="w-3.5 h-3.5" />
                    </button>

                    {currentPath && currentPath !== 'DRIVES' ? (
                      <label className={`px-3.5 py-1.5 bg-[#F4F5F7] hover:bg-white text-xs font-semibold rounded-xl text-[#090A0D] flex items-center gap-1.5 cursor-pointer transition-colors ${uploadState?.status === 'uploading' ? 'opacity-50 pointer-events-none' : ''}`}>
                        <Icons.Upload className="w-3.5 h-3.5" />
                        <span>Upload here</span>
                        <input type="file" onChange={handleFileUpload} className="hidden" />
                      </label>
                    ) : (
                      <button
                        onClick={() => {
                          const dl = shortcutsList.find(s => s.name === 'Downloads');
                          if (dl) fetchFiles(dl.path);
                        }}
                        className="px-3.5 py-1.5 bg-[#4D8EFF] hover:bg-[#629BFF] text-xs font-semibold rounded-xl text-white flex items-center gap-1.5 transition-colors"
                      >
                        <Icons.Download className="w-3.5 h-3.5" />
                        <span>Open Downloads</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Horizontal Visual Upload Progress & Speed Bar */}
                <AnimatePresence>
                  {uploadState && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="p-4 sm:p-5 rounded-2xl panel-surface border-[#4D8EFF]/40 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-9 h-9 rounded-xl recessed-well flex items-center justify-center flex-shrink-0 ${
                            uploadState.status === 'completed' ? 'text-[#28D17C]' :
                            uploadState.status === 'error' ? 'text-[#EF4444]' : 'text-[#4D8EFF]'
                          }`}>
                            {uploadState.status === 'completed' ? <Icons.Check className="w-4 h-4" /> : <Icons.Upload className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#F4F5F7] truncate max-w-xs sm:max-w-md flex items-center gap-2">
                              <span className="truncate">{uploadState.fileName}</span>
                              {uploadState.status === 'uploading' && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#4D8EFF]/15 text-[#6DA2FF] font-medium">
                                  Uploading
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#8E95A5] font-mono tabular-nums mt-0.5 truncate">
                              {formatBytes(uploadState.loaded)} / {formatBytes(uploadState.total)} · {uploadState.percent}% · Dest: <span className="text-[#D1D6E0]">{uploadState.destDir}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-auto flex-shrink-0">
                          {uploadState.status === 'uploading' && (
                            <>
                              <div className="px-3 py-1 rounded-lg recessed-well flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#4D8EFF] animate-pulse" />
                                <span className="font-mono text-xs font-semibold text-[#6DA2FF] tabular-nums">
                                  {uploadState.speedStr}
                                </span>
                              </div>
                              <span className="text-xs font-mono text-[#9BA3B4] px-2.5 py-1 rounded-lg recessed-well tabular-nums">
                                {uploadState.etaStr}
                              </span>
                              <button
                                onClick={cancelUpload}
                                className="w-7 h-7 rounded-lg bay-surface hover:border-[#EF4444]/50 text-[#9BA3B4] hover:text-[#EF4444] flex items-center justify-center transition-colors"
                                title="Cancel upload"
                              >
                                <Icons.Close className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {uploadState.status === 'completed' && (
                            <span className="px-3 py-1 rounded-lg bg-[#28D17C]/15 text-[#34DF8A] border border-[#28D17C]/30 text-xs font-medium flex items-center gap-1.5">
                              <Icons.Check className="w-3.5 h-3.5" />
                              <span>Transfer complete</span>
                            </span>
                          )}
                          {uploadState.status === 'error' && (
                            <span className="px-3 py-1 rounded-lg bg-[#EF4444]/15 text-[#F87171] border border-[#EF4444]/30 text-xs font-medium">
                              {uploadState.error || 'Transfer failed'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="relative w-full h-2.5 recessed-well rounded-full overflow-hidden p-0.5">
                        <div
                          className={`h-full rounded-full relative overflow-hidden transition-all duration-150 ease-out ${
                            uploadState.status === 'completed'
                              ? 'bg-[#28D17C]'
                              : uploadState.status === 'error'
                                ? 'bg-[#EF4444]'
                                : 'bg-gradient-to-r from-[#3574E8] to-[#6DA2FF]'
                          }`}
                          style={{ width: `${Math.max(2, uploadState.percent)}%` }}
                        >
                          {uploadState.status === 'uploading' && (
                            <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.4),transparent)] shimmer-bar" />
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* File Explorer Container */}
                <div className="rounded-2xl panel-surface overflow-hidden">
                  {/* Drive Bay Grid when at Root */}
                  {isDrivesView && drivesList.length > 0 && (
                    <div className="p-5">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h3 className="text-sm font-semibold text-[#F4F5F7]">Mounted system drives</h3>
                          <p className="text-xs text-[#7F8799]">Select any local volume to browse or upload files</p>
                        </div>
                        <span className="text-xs font-mono text-[#7F8799] px-2.5 py-1 rounded-lg recessed-well">
                          {drivesList.length} available
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {drivesList.map((d, i) => (
                          <motion.button
                            key={i}
                            whileTap={{ scale: 0.985 }}
                            onClick={() => fetchFiles(d.path)}
                            className="p-4 rounded-xl bay-surface hover:border-[#4D8EFF]/60 text-left transition-colors flex items-center justify-between group"
                          >
                            <div className="flex items-center gap-3.5">
                              <div className="w-10 h-10 rounded-xl recessed-well flex items-center justify-center text-[#4D8EFF] group-hover:text-[#6DA2FF] transition-colors">
                                <Icons.Drive className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-[#F4F5F7] flex items-center gap-2">
                                  <span className="font-mono">{d.name}</span>
                                  <span className="text-[11px] font-normal px-2 py-0.5 rounded bg-[#12141A] text-[#8E95A5] border border-[#232733]">
                                    {d.name.startsWith('C') ? 'System' : 'Volume'}
                                  </span>
                                </div>
                                <div className="text-xs text-[#7F8799] mt-0.5">Open directory</div>
                              </div>
                            </div>
                            <Icons.ChevronRight className="w-4 h-4 text-[#6B7280] group-hover:text-[#F4F5F7] group-hover:translate-x-0.5 transition-all" />
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Parent Row */}
                  {parentPath && (
                    <button
                      onClick={() => fetchFiles(parentPath)}
                      className="w-full p-3.5 px-5 flex items-center gap-3 bg-[#101218] hover:bg-[#171A22] text-[#6DA2FF] text-xs font-medium border-b border-[#1E222D] transition-colors text-left"
                    >
                      <Icons.ArrowUp className="w-3.5 h-3.5" />
                      <span className="font-mono">.. Parent folder</span>
                    </button>
                  )}

                  {filesLoading ? (
                    <div className="p-14 text-center text-[#7F8799] flex flex-col items-center gap-3">
                      <div className="w-5 h-5 border-2 border-[#4D8EFF] border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs">Reading directory...</span>
                    </div>
                  ) : isDrivesView ? null : files.length === 0 ? (
                    <div className="p-14 text-center text-[#7F8799] flex flex-col items-center gap-2">
                      <div className="w-10 h-10 rounded-xl bay-surface flex items-center justify-center text-[#6B7280] mb-1">
                        <Icons.Folder className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-medium text-[#CBD2DF]">This folder is empty</p>
                      <p className="text-xs">Drag a file anywhere here or use Upload here to add items.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#1A1D26]">
                      {files.map((file, idx) => (
                        <div
                          key={idx}
                          onClick={() => file.isDirectory && fetchFiles(file.path)}
                          className={`px-5 py-3.5 flex items-center justify-between gap-4 transition-colors ${
                            file.isDirectory
                              ? 'hover:bg-[#171A22] cursor-pointer'
                              : 'hover:bg-[#151820]'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className={`w-8 h-8 rounded-lg recessed-well flex items-center justify-center flex-shrink-0 ${
                              file.isDrive ? 'text-[#4D8EFF]' : file.isDirectory ? 'text-[#6DA2FF]' : 'text-[#8E95A5]'
                            }`}>
                              {file.isDrive ? <Icons.Drive className="w-4 h-4" /> : file.isDirectory ? <Icons.Folder className="w-4 h-4" /> : <Icons.File className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0">
                              <div className={`text-sm truncate ${file.isDirectory ? 'font-semibold text-[#F4F5F7]' : 'font-medium text-[#D1D6E0]'}`}>
                                {file.name}
                              </div>
                              <div className="text-xs text-[#6B7280] font-mono tabular-nums mt-0.5">
                                {file.isDirectory ? (file.isDrive ? 'Local drive' : 'Folder') : formatBytes(file.size)}
                                {file.mtime && ` · ${new Date(file.mtime).toLocaleDateString()}`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                            {!file.isDirectory && (
                              <a
                                href={`/api/download?file=${encodeURIComponent(file.path)}`}
                                className="p-2 rounded-lg bay-surface hover:border-[#3A4154] text-[#CBD2DF] hover:text-white transition-colors"
                                title="Download file"
                              >
                                <Icons.Download className="w-4 h-4" />
                              </a>
                            )}
                            {!file.isDrive && (
                              <button
                                onClick={() => deleteFile(file.path, file.name)}
                                className="p-2 rounded-lg bay-surface hover:border-[#EF4444]/40 text-[#8E95A5] hover:text-[#F87171] transition-colors"
                                title="Delete item"
                              >
                                <Icons.Trash className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: LIVE ACTIVITY LOGS */}
            {activeTab === 'logs' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bay-surface flex items-center justify-center text-[#4D8EFF]">
                      <Icons.Terminal className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#F4F5F7]">Protocol activity stream</h3>
                      <p className="text-xs text-[#7F8799]">Live control and data commands across connected devices</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setLogs([])}
                    className="px-3 py-1.5 rounded-xl bay-surface hover:border-[#3A4154] text-xs font-medium text-[#9BA3B4] hover:text-[#F4F5F7] transition-colors"
                  >
                    Clear stream
                  </button>
                </div>

                <div
                  ref={logContainerRef}
                  className="h-[26rem] rounded-2xl recessed-well p-4 font-mono text-xs overflow-y-auto custom-scrollbar space-y-1.5"
                >
                  {logs.length === 0 ? (
                    <div className="text-[#565D6D] py-8 text-center">Waiting for incoming FTP commands...</div>
                  ) : (
                    logs.map((log, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 leading-relaxed">
                        <span className="text-[#565D6D] select-none tabular-nums">[{log.timestamp}]</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex-shrink-0 ${
                          log.direction === 'IN' ? 'bg-[#4D8EFF]/15 text-[#6DA2FF]' :
                          log.direction === 'OUT' ? 'bg-[#28D17C]/15 text-[#34DF8A]' :
                          'bg-[#EF4444]/15 text-[#F87171]'
                        }`}>
                          {log.direction}
                        </span>
                        <span className="text-[#D1D6E0] break-all">
                          {log.command && <strong className="text-[#FBBF24] font-semibold mr-1.5">{log.command}</strong>}
                          {log.argument && <span className="text-[#CBD2DF] mr-2">{log.argument}</span>}
                          {log.code && <span className="text-[#34DF8A] font-semibold mr-1.5">{log.code}</span>}
                          {log.message && <span className="text-[#9BA3B4]">{log.message}</span>}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: CONFIGURATION */}
            {activeTab === 'settings' && (
              <div className="max-w-2xl mx-auto p-6 sm:p-8 rounded-3xl panel-surface">
                <div className="mb-6">
                  <h3 className="text-lg font-bold text-[#F4F5F7]">Server configuration</h3>
                  <p className="text-xs text-[#7F8799] mt-1">Adjust port bindings, credentials, and transfer permissions.</p>
                </div>
                <form onSubmit={saveSettings} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#9BA3B4] mb-1.5">FTP port</label>
                      <input
                        type="number"
                        value={settings.port}
                        onChange={(e) => setSettings({ ...settings, port: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                      <p className="text-[11px] text-[#6B7280] mt-1.5">Ports above 1024 work without admin elevation.</p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#9BA3B4] mb-1.5">Default startup folder</label>
                      <input
                        type="text"
                        value={settings.rootDir}
                        onChange={(e) => setSettings({ ...settings, rootDir: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                      <p className="text-[11px] text-[#6B7280] mt-1.5">Fallback path when multi-drive mode is disabled.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#9BA3B4] mb-1.5">Username</label>
                      <input
                        type="text"
                        value={settings.user}
                        onChange={(e) => setSettings({ ...settings, user: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-sm text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#9BA3B4] mb-1.5">Password</label>
                      <input
                        type="password"
                        placeholder="Leave unchanged or enter new"
                        value={settings.password === '••••••••' ? '' : settings.password}
                        onChange={(e) => setSettings({ ...settings, password: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-sm text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                    </div>
                  </div>

                  <div className="pt-2 space-y-3 border-t border-[#1E222D]">
                    <div
                      onClick={() => setSettings({ ...settings, anonymous: !settings.anonymous })}
                      className="flex items-center justify-between p-3.5 rounded-xl bay-surface cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-medium text-[#F4F5F7]">Allow anonymous login</div>
                        <div className="text-xs text-[#7F8799]">Recommended for trusted home Wi-Fi networks</div>
                      </div>
                      <button
                        type="button"
                        className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${settings.anonymous ? 'bg-[#4D8EFF]' : 'bg-[#252A36]'}`}
                      >
                        <span className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${settings.anonymous ? 'translate-x-4' : 'translate-x-0'}`} />
                      </button>
                    </div>

                    <div
                      onClick={() => setSettings({ ...settings, readOnly: !settings.readOnly })}
                      className="flex items-center justify-between p-3.5 rounded-xl bay-surface cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-medium text-[#F4F5F7]">Read-only mode</div>
                        <div className="text-xs text-[#7F8799]">Block uploads, edits, and deletions from remote clients</div>
                      </div>
                      <button
                        type="button"
                        className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${settings.readOnly ? 'bg-[#4D8EFF]' : 'bg-[#252A36]'}`}
                      >
                        <span className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${settings.readOnly ? 'translate-x-4' : 'translate-x-0'}`} />
                      </button>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      className="w-full py-3 bg-[#F4F5F7] hover:bg-white text-[#090A0D] text-sm font-semibold rounded-xl transition-colors"
                    >
                      Save and apply changes
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 5: ARCHITECTURE & ANDROID */}
            {activeTab === 'mobile' && (
              <div className="space-y-4">
                <div className="p-6 rounded-2xl panel-surface">
                  <h3 className="text-lg font-bold text-[#F4F5F7]">Cross-platform architecture</h3>
                  <p className="text-xs sm:text-sm text-[#8E95A5] mt-1 max-w-2xl">
                    Reverse-engineered teardown of Android Wi-Fi FTP lifecycle constraints paired with our Windows Node.js host engine and Kotlin Android service.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-6 rounded-2xl panel-surface space-y-4">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#4D8EFF]" />
                      <h4 className="text-sm font-semibold text-[#F4F5F7]">Android REA findings</h4>
                    </div>
                    <p className="text-xs text-[#8E95A5] leading-relaxed">
                      Key mechanisms extracted from inspecting <code className="font-mono text-[#6DA2FF]">com.medhaapps.wififtpserver</code>:
                    </p>
                    <ul className="space-y-2.5 text-xs text-[#9BA3B4] leading-relaxed">
                      <li><strong className="text-[#F4F5F7]">Foreground service:</strong> Runs a persistent notification service so Android does not suspend idle sockets after 30 seconds.</li>
                      <li><strong className="text-[#F4F5F7]">High-perf WifiLock:</strong> Acquires <code className="font-mono text-[#D1D6E0]">WIFI_MODE_FULL_HIGH_PERF</code> to prevent packet throttling when the screen locks.</li>
                      <li><strong className="text-[#F4F5F7]">RFC 959 passive core:</strong> Dynamically negotiates ephemeral PASV data sockets compatible with Windows Explorer UTF-8 mode.</li>
                      <li><strong className="text-[#F4F5F7]">All-files storage access:</strong> Uses <code className="font-mono text-[#D1D6E0]">MANAGE_EXTERNAL_STORAGE</code> for full internal and SD card browsing.</li>
                    </ul>
                  </div>

                  <div className="p-6 rounded-2xl panel-surface space-y-4">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#28D17C]" />
                      <h4 className="text-sm font-semibold text-[#F4F5F7]">MatrixWifi-Server stack</h4>
                    </div>
                    <p className="text-xs text-[#8E95A5] leading-relaxed">
                      Native modules bundled inside this workspace:
                    </p>
                    <ul className="space-y-2.5 text-xs text-[#9BA3B4] leading-relaxed">
                      <li><strong className="text-[#F4F5F7]">Windows host daemon:</strong> Pure Node.js FTP server in <code className="font-mono text-[#D1D6E0]">server/ftp-server.js</code> with virtualized multi-drive root.</li>
                      <li><strong className="text-[#F4F5F7]">HTTP bridge & SSE:</strong> Zero-install mobile web manager in <code className="font-mono text-[#D1D6E0]">server/web-server.js</code> with live event streaming.</li>
                      <li><strong className="text-[#F4F5F7]">Android Kotlin service:</strong> Native implementation in <code className="font-mono text-[#D1D6E0]">android/</code> with CI build pipeline in <code className="font-mono text-[#D1D6E0]">.github/workflows/build-apk.yml</code>.</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </main>

          {/* Floating Transfer Pill (Visible across non-file tabs during active uploads) */}
          <AnimatePresence>
            {uploadState && activeTab !== 'files' && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                onClick={() => setActiveTab('files')}
                className="fixed bottom-5 right-5 z-40 max-w-xs w-full p-4 panel-surface border-[#4D8EFF]/40 rounded-2xl space-y-2.5 cursor-pointer hover:border-[#4D8EFF] transition-colors"
                title="Open Files & Drives"
              >
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-[#F4F5F7] truncate">{uploadState.fileName}</span>
                  <span className="font-mono text-[#6DA2FF] font-semibold tabular-nums flex-shrink-0">
                    {uploadState.speedStr}
                  </span>
                </div>
                <div className="w-full h-2 recessed-well rounded-full overflow-hidden p-0.5">
                  <div
                    className="h-full bg-[#4D8EFF] rounded-full transition-all duration-150 relative overflow-hidden"
                    style={{ width: `${Math.max(2, uploadState.percent)}%` }}
                  >
                    {uploadState.status === 'uploading' && (
                      <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.4),transparent)] shimmer-bar" />
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-[#8E95A5] tabular-nums">
                  <span>{uploadState.percent}% ({formatBytes(uploadState.loaded)} / {formatBytes(uploadState.total)})</span>
                  <span>{uploadState.etaStr}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Non-blocking Toast */}
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bay-surface shadow-2xl flex items-center gap-2 text-xs font-medium text-[#F4F5F7]"
              >
                <span className={`w-2 h-2 rounded-full ${
                  toast.tone === 'success' ? 'bg-[#28D17C]' :
                  toast.tone === 'error' ? 'bg-[#EF4444]' : 'bg-[#4D8EFF]'
                }`} />
                <span>{toast.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* QR Code Pairing Modal */}
          <AnimatePresence>
            {qrModalOpen && (
              <div
                onClick={() => setQrModalOpen(false)}
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  onClick={e => e.stopPropagation()}
                  className="panel-surface p-6 rounded-3xl max-w-sm w-full text-center space-y-5"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-left">
                      <h4 className="font-semibold text-base text-[#F4F5F7]">Pair mobile device</h4>
                      <p className="text-xs text-[#7F8799]">Scan on the same Wi-Fi network</p>
                    </div>
                    <button
                      onClick={() => setQrModalOpen(false)}
                      className="w-8 h-8 rounded-xl bay-surface text-[#8E95A5] hover:text-[#F4F5F7] flex items-center justify-center transition-colors"
                    >
                      <Icons.Close className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Protocol Switcher */}
                  <div className="flex recessed-well p-1 rounded-xl text-xs">
                    <button
                      onClick={() => setQrType('web')}
                      className={`flex-1 py-1.5 rounded-lg font-medium transition-colors ${
                        qrType === 'web'
                          ? 'bay-surface text-[#F4F5F7]'
                          : 'text-[#7F8799] hover:text-[#D1D6E0]'
                      }`}
                    >
                      Phone browser
                    </button>
                    <button
                      onClick={() => setQrType('ftp')}
                      className={`flex-1 py-1.5 rounded-lg font-medium transition-colors ${
                        qrType === 'ftp'
                          ? 'bay-surface text-[#F4F5F7]'
                          : 'text-[#7F8799] hover:text-[#D1D6E0]'
                      }`}
                    >
                      FTP client app
                    </button>
                  </div>

                  <div className="p-3 bg-white rounded-2xl inline-block mx-auto shadow-xl">
                    <img
                      src={`/api/qr.svg?text=${encodeURIComponent(qrTargetUrl)}`}
                      alt="Scan QR Code"
                      className="w-48 h-48 block mx-auto"
                      loading="eager"
                    />
                  </div>

                  <div className="p-3 recessed-well rounded-xl flex items-center justify-between gap-2 text-left">
                    <p className="font-mono text-xs text-[#6DA2FF] break-all">
                      {qrTargetUrl}
                    </p>
                    <button
                      onClick={() => copyText(qrTargetUrl, 'qr')}
                      className="p-1.5 rounded-lg bay-surface text-[#9BA3B4] hover:text-white flex-shrink-0"
                      title="Copy URL"
                    >
                      {copiedKey === 'qr' ? <Icons.Check className="w-3.5 h-3.5 text-[#28D17C]" /> : <Icons.Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <p className="text-xs text-[#8E95A5] leading-relaxed">
                    {qrType === 'web'
                      ? 'Point your phone camera here to open the web file explorer in Chrome or Safari.'
                      : 'Scan or paste into Solid Explorer, Cx File Explorer, or Windows File Explorer.'}
                  </p>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>
      );
    }

    ReactDOM.createRoot(document.getElementById('root')).render(<App />);
