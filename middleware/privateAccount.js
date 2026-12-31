/**
 * The fields an account's owner or an administrator may see.
 * Never includes the password hash or the stored token.
 */
export default function privateAccount(account) {
  return {
    id: account.id,
    created_at: account.created_at,
    role_id: account.role_id,
    username: account.username,
    email: account.email,
    avatar_url: account.avatar_url,
    first_name: account.first_name,
    last_name: account.last_name,
    role: account.role,
  };
}
