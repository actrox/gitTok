"use client";

import { useEffect, useState, type FormEvent } from "react";
import { fetchGitHubProfile } from "@/lib/github-client";
import { MYMEMORY_EMAIL_KEY } from "@/lib/translate";
import type { AuthState } from "@/lib/types";
import { useDialog } from "@/lib/useDialog";
import { Avatar } from "./Avatar";
import {
  CheckIcon,
  CloseIcon,
  ExternalIcon,
  KeyIcon,
  LogOutIcon,
  ShieldIcon,
  SparkleIcon,
} from "./icons";

interface LoginSheetProps {
  auth: AuthState | null;
  onClose: () => void;
  onLogin: (auth: AuthState) => void | Promise<void>;
  onLogout: () => void;
  onResetRecommendations: () => void;
}

const TOKEN_PAGE = "https://github.com/settings/personal-access-tokens/new";

export function LoginSheet({ auth, onClose, onLogin, onLogout, onResetRecommendations }: LoginSheetProps) {
  const { panelRef, closeButtonRef, onKeyDown } = useDialog(onClose);
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preferences = (
    <section className="translate-quota">
      <h3>个性化推荐</h3>
      <p>停留、快划、阅读和推荐反馈记录只保存在本机，最多保留 500 个项目。清除后仍会参考你的 Star。</p>
      <button type="button" className="btn-small" onClick={onResetRecommendations}>清除浏览偏好</button>
    </section>
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const trimmed = token.trim();
    if (!trimmed) {
      setError("请粘贴 GitHub Token。");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const profile = await fetchGitHubProfile(trimmed);
      await onLogin({ token: trimmed, ...profile });
      setToken("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "连接 GitHub 失败，请稍后再试。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="sheet login-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
        ref={panelRef}
        onKeyDown={onKeyDown}
      >
        <div className="sheet-handle" aria-hidden="true" />

        <header className="login-head">
          <div>
            <span className="eyebrow">GITHUB ACCOUNT</span>
            <h2 id="login-title">{auth ? "已连接 GitHub" : "连接 GitHub"}</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="关闭 GitHub 账号设置"
            ref={closeButtonRef}
          >
            <CloseIcon size={21} />
          </button>
        </header>

        {auth ? (
          <div className="login-body">
            <div className="auth-card">
              <Avatar className="auth-avatar" src={auth.avatarUrl} name={auth.login} loading="eager" />
              <div className="auth-text">
                <span className="auth-name">{auth.name || auth.login}</span>
                <span className="auth-login">@{auth.login}</span>
              </div>
              <span className="auth-status">
                <i aria-hidden="true" />
                已连接
              </span>
            </div>

            <div className="login-benefits">
              <div className="login-benefit">
                <CheckIcon size={17} />
                <div>
                  <strong>已使用账号搜索额度</strong>
                  <p>榜单和搜索共用额度，剩余次数以 GitHub 返回的结果为准。</p>
                </div>
              </div>
              <div className="login-benefit">
                <ShieldIcon size={17} />
                <div>
                  <strong>Token 不随备份导出</strong>
                  <p>网页版使用浏览器本地存储，Android 版加密保存。</p>
                </div>
              </div>
            </div>

            <div className="login-actions">
              <a
                className="btn-outline"
                href={auth.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                打开 GitHub 主页
                <ExternalIcon size={15} />
              </a>
              <button type="button" className="btn-danger-ghost" onClick={onLogout}>
                <LogOutIcon size={16} />
                退出登录
              </button>
            </div>

            <p className="login-note">
              在公共设备上使用完，记得退出登录并清除应用数据或浏览器数据。
            </p>

            {preferences}
            <TranslationQuotaSettings />
          </div>
        ) : (
          <form className="login-body" onSubmit={handleSubmit}>
            <div className="login-intro">
              <div className="login-icon" aria-hidden="true">
                <KeyIcon size={22} />
              </div>
              <div>
                <h3>用 Personal Access Token 登录</h3>
                <p>浏览和搜索无需登录。连接后，Star、Fork 和 Watch 会直接同步到你的 GitHub 账号。</p>
              </div>
            </div>

            <ol className="login-steps">
              <li>
                <span>1</span>
                <div>
                  登录 GitHub，打开{" "}
                  <a href={TOKEN_PAGE} target="_blank" rel="noopener noreferrer">
                    Fine-grained tokens 页面
                    <ExternalIcon size={12} />
                  </a>
                  。
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  建议命名为 GitTok，并设置较短的有效期。只看公开项目时选择 Public Repositories (read-only)。
                  如需操作仓库，请仅授予对应权限。
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  生成后复制 <code>github_pat_...</code>，粘贴到下面。经典
                  Token（<code>ghp_...</code>）也可以。
                </div>
              </li>
            </ol>

            <label className="token-label" htmlFor="github-token">
              GitHub Token
            </label>
            <div className={`token-field${error ? " has-error" : ""}`}>
              <KeyIcon size={17} />
              <input
                id="github-token"
                name="github-token"
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="github_pat_..."
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "token-error" : undefined}
                disabled={loading}
              />
            </div>
            {error && (
              <p className="login-error" id="token-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="btn-primary login-submit"
              disabled={loading || !token.trim()}
            >
              {loading ? (
                <>
                  <span className="spinner spinner-dark" aria-hidden="true" />
                  正在验证…
                </>
              ) : (
                "验证并连接"
              )}
            </button>

            <p className="login-note">
              <ShieldIcon size={13} />
              Token 用于向 GitHub 验证身份。Android 版通过 Keystore 加密保存，网页版以明文保存在 localStorage。请只在可信设备上登录。
            </p>

            {preferences}
            <TranslationQuotaSettings />
          </form>
        )}
      </div>
    </>
  );
}

function TranslationQuotaSettings() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      setEmail(window.localStorage.getItem(MYMEMORY_EMAIL_KEY) ?? "");
    } catch {
      // Storage disabled: the segment is simply not shown as saved.
    }
  }, []);

  function save() {
    const trimmed = email.trim();
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("邮箱格式看起来不对。");
      return;
    }
    try {
      window.localStorage.setItem(MYMEMORY_EMAIL_KEY, trimmed);
    } catch {
      setError("保存失败：浏览器存储不可用。");
      return;
    }
    setEmail(trimmed);
    setError(null);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2400);
  }

  return (
    <section className="translate-quota" aria-labelledby="translate-quota-title">
      <h3 id="translate-quota-title">
        <SparkleIcon size={15} />
        翻译额度（可选）
      </h3>
      <p>
        翻译时，文本会发送给 MyMemory。填写邮箱可申请更高额度，邮箱也会随翻译请求发送。
      </p>
      <div className="translate-quota-row">
        <input
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              save();
            }
          }}
          placeholder="name@example.com"
          aria-label="MyMemory 邮箱"
          autoComplete="email"
        />
        <button type="button" onClick={save}>
          保存
        </button>
      </div>
      {error && (
        <p className="translate-quota-error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="translate-quota-saved" role="status">
          翻译设置已保存。
        </p>
      )}
    </section>
  );
}
