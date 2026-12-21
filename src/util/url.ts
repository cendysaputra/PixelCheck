/** Hide the password in any `scheme://user:password@host` inside the text, for logs and reports */
export function redactUrlCredentials(text: string): string {
  return text
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s/?#@:]*:)[^\s/?#@]*@/gi, "$1***@")
    .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)([^\s/?#@:]+)@/gi, (whole, scheme: string, user: string) =>
      looksLikeToken(user) ? `${scheme}***@` : whole,
    );
}

/** A user name that is really a token (https://ghp_xxx@github.com/...), not a person's login name */
function looksLikeToken(user: string): boolean {
  return /^(ghp_|gho_|ghs_|github_pat_|glpat-|xox[abp]-|sk-)/i.test(user) || (user.length >= 20 && /\d/.test(user) && /[a-z]/i.test(user));
}
