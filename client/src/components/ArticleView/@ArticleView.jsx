import React, { useEffect, useState } from 'react';
import './ArticleView.css';
import Button from '../Button/@Button.jsx';
import Comments from '../Comments/@Comments.jsx';
import { authService } from '../../services/authService.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useNavigate } from 'react-router-dom';

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? '' : 'http://localhost:3001');

export default function ArticleView({ id, totalCount = 0, refreshKey = 0, onEdit }) {
	const [article, setArticle] = useState(null);
	const [versions, setVersions] = useState([]);
	const [selectedVersion, setSelectedVersion] = useState(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState('');
	const [exportingPdf, setExportingPdf] = useState(false);
	const { logout, user } = useAuth();
	const navigate = useNavigate();

	const canEdit = () => {
		if (!user || !article) return false;
		if (article.isVersion === true) return false;
		return user.role === 'admin' || article.userId === user.id;
	};

	useEffect(() => {
		let ignore = false;
		async function load() {
            if (!id) {
                setArticle(null);
				setVersions([]);
				setSelectedVersion(null);
                setError('');
                setLoading(false);
                return;
            }
			setLoading(true);
			setError('');
			try {
				const res = await fetch(`${API_BASE_URL}/api/articles/${id}`, {
					headers: authService.getAuthHeader()
				});
				if (!res.ok) {
					if (res.status === 401 || res.status === 403) {
						logout();
						navigate('/login');
						return;
					}
					throw new Error('Failed to fetch');
				}
				const data = await res.json();
				if (!ignore) {
					setArticle(data);
					setSelectedVersion(null);
				}

				try {
					const versionsRes = await fetch(`${API_BASE_URL}/api/articles/${id}/versions`, {
						headers: authService.getAuthHeader()
					});
					if (versionsRes.status === 401 || versionsRes.status === 403) {
						logout();
						navigate('/login');
						return;
					}
					if (versionsRes.ok) {
						const versionsData = await versionsRes.json();
						if (!ignore) setVersions(versionsData);
					}
				} catch (e) {
					console.warn('Could not load versions:', e);
				}
			} catch (e) {
				if (!ignore) setError('Could not load the article.');
			} finally {
				if (!ignore) setLoading(false);
			}
		}
		load();
		return () => { ignore = true; };
	}, [id, refreshKey]);

	useEffect(() => {
		if (!id) return;
		
		let ignore = false;
		async function loadVersion() {
			setLoading(true);
			setError('');
			try {
				const url = selectedVersion === null 
					? `${API_BASE_URL}/api/articles/${id}`
					: `${API_BASE_URL}/api/articles/${id}?version=${selectedVersion}`;
				
				const res = await fetch(url, {
					headers: authService.getAuthHeader()
				});
				if (!res.ok) {
					if (res.status === 401 || res.status === 403) {
						logout();
						navigate('/login');
						return;
					}
					if (res.status === 404) {
						if (!ignore) {
							setSelectedVersion(null);
							setError('');
						}
						return;
					}
					throw new Error('Failed to fetch version');
				}
				const data = await res.json();
				if (!ignore) {
					setArticle(data);
					setError('');
				}
			} catch (e) {
				if (!ignore) {
					if (e.message && !e.message.includes('404')) {
						setError('Could not load the version.');
					} else {
						setSelectedVersion(null);
						setError('');
					}
				}
			} finally {
				if (!ignore) setLoading(false);
			}
		}
		loadVersion();
		return () => { ignore = true; };
	}, [id, selectedVersion]);

	const handleAttachmentClick = async (attachment) => {
		try {
			const token = authService.getToken();
			if (!token) {
				logout();
				navigate('/login');
				return;
			}
			
			const url = `${API_BASE_URL}/api/attachments/${attachment.filename}`;
			const res = await fetch(url, {
				headers: authService.getAuthHeader()
			});
			
			if (res.status === 401 || res.status === 403) {
				logout();
				navigate('/login');
				return;
			}
			
			if (!res.ok) {
				throw new Error('Failed to load attachment');
			}
			
			const blob = await res.blob();
			const blobUrl = URL.createObjectURL(blob);
			window.open(blobUrl, '_blank');
			
			setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
		} catch (e) {
			console.error('Failed to open attachment:', e);
			alert('Failed to open attachment. Please try again.');
		}
	};

	const formatFileSize = (bytes) => {
		if (bytes < 1024) return bytes + ' B';
		if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
		return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
	};

	const handleVersionChange = (e) => {
		const version = e.target.value === 'current' ? null : parseInt(e.target.value, 10);
		setSelectedVersion(version);
	};

	const handleEdit = () => {
		if (onEdit && id) {
			onEdit(id);
		}
	};

	const handleExportPdf = async () => {
		if (!id) return;
		setExportingPdf(true);
		try {
			const url = `${API_BASE_URL}/api/articles/${id}/pdf`;
			const res = await fetch(url, {
				headers: authService.getAuthHeader()
			});
			if (res.status === 401 || res.status === 403) {
				logout();
				navigate('/login');
				return;
			}
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				throw new Error(err.error || 'Export failed');
			}
			const blob = await res.blob();
			const disposition = res.headers.get('Content-Disposition');
			let filename = (article?.title || 'article').replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').slice(0, 80) + '.pdf';
			if (disposition) {
				const match = /filename="?([^";\n]+)"?/.exec(disposition);
				if (match) filename = match[1].trim();
			}
			const blobUrl = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = blobUrl;
			a.download = filename;
			a.click();
			URL.revokeObjectURL(blobUrl);
		} catch (e) {
			console.error('PDF export error:', e);
			alert(e.message || 'Failed to export PDF.');
		} finally {
			setExportingPdf(false);
		}
	};

	const isViewingVersion = article?.isVersion === true;

	return (
		<div className="card">
			{!id && (totalCount === 0 ? (
				<div>
					<div>No articles yet. Create one to preview.</div>
				</div>
			) : <div>Select an article to view.</div>)}
			{loading && <div>Loading…</div>}
            {error && <div className="error-text">{error}</div>}
            {id && article && (
				<div>
					{versions.length > 0 && (
						<div className="version-section">
							<div className="version-header">
								<label htmlFor="version-select" style={{ marginRight: '8px', fontWeight: '500' }}>
									Version:
								</label>
								<select
									id="version-select"
									className="version-select"
									value={selectedVersion === null ? 'current' : selectedVersion}
									onChange={handleVersionChange}
								>
									<option value="current">
										Current (v{article.currentVersion || versions.length + 1})
									</option>
									{versions.map((v) => (
										<option key={v.id} value={v.versionNumber}>
											Version {v.versionNumber} - {new Date(v.createdAt).toLocaleString()}
										</option>
									))}
								</select>
							</div>
							{isViewingVersion && (
								<div className="version-warning">
									⚠️ You are viewing an old version (v{article.versionNumber}). This version is read-only.
								</div>
							)}
						</div>
					)}

					{article.attachments && article.attachments.length > 0 && (
						<div className="attachments-section">
							<div className="attachments-header">
								<strong>Attachments ({article.attachments.length})</strong>
							</div>
							<div className="attachments-list">
								{article.attachments.map((att) => (
									<div key={att.id} className="attachment-item" onClick={() => handleAttachmentClick(att)}>
										<div className="attachment-icon">
											{att.mimetype.startsWith('image/') ? '🖼️' : '📄'}
										</div>
										<div className="attachment-info">
											<div className="attachment-name">{att.originalName}</div>
											<div className="attachment-meta">{formatFileSize(att.size)}</div>
										</div>
									</div>
								))}
							</div>
						</div>
					)}
					<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
						<h3 className="article-title" style={{ margin: 0 }}>{article.title}</h3>
						<div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
							<Button
								onClick={handleExportPdf}
								variant="secondary"
								disabled={exportingPdf}
								title="Download this article as a PDF file"
								aria-label={exportingPdf ? 'Exporting PDF…' : 'Export as PDF'}
								aria-busy={exportingPdf}
							>
								{exportingPdf ? 'Exporting…' : 'Export as PDF'}
							</Button>
							{canEdit() && (
								<Button onClick={handleEdit} variant="secondary">
									Edit
								</Button>
							)}
						</div>
					</div>
					<div dangerouslySetInnerHTML={{ __html: article.content }} />
					
					<Comments 
						articleId={id} 
						comments={article.comments || []}
						onCommentAdded={() => {
							const url = selectedVersion === null 
								? `${API_BASE_URL}/api/articles/${id}`
								: `${API_BASE_URL}/api/articles/${id}?version=${selectedVersion}`;
							fetch(url, {
								headers: authService.getAuthHeader()
							})
								.then(res => {
									if (res.status === 401 || res.status === 403) {
										logout();
										navigate('/login');
										return null;
									}
									return res.json();
								})
								.then(data => {
									if (data) setArticle(data);
								})
								.catch(err => console.error('Failed to refresh comments:', err));
						}}
					/>
				</div>
			)}
		</div>
	);
}


