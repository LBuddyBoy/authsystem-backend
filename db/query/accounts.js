import jwt from "jsonwebtoken";
import db from "#db/client";
import { getDefaultRole } from "./roles.js";
import { isValid } from "#util/util";

export const ACCOUNT_RETURNS = `id, username, email, role_id, first_name, last_name, created_at, avatar_url`;
export const ROLE_RETURNS = `id, name, weight, icon, is_default, is_staff, permissions, inheritance`;

export const MAPPED_ACCOUNT_RETURNS = (identifier) =>
  ACCOUNT_RETURNS.split(", ")
    .map((s) => identifier + "." + s)
    .toString();
export const MAPPED_ROLE_RETURNS = ROLE_RETURNS.split(", ")
  .map((s) => "r." + s + " AS role_" + s)
  .toString();

const ALLOWED_FIELDS = [
  "username",
  "email",
  "first_name",
  "last_name",
  "role_id",
];

// Column names go straight into the SQL, so only these may be updated.
const UPDATABLE_FIELDS = [...ALLOWED_FIELDS, "avatar_url", "password"];

/**
 *
 * @param username the username of the new account
 * @param email the email of the new account
 * @param password the unhashed password of the new account
 *
 * @returns the account created
 * @returns undefined if it can't be created
 *
 */
export async function createAccount({ username, email, password, role_id }) {
  const SQL = `
    INSERT INTO accounts(username, email, password, role_id)
    VALUES($1, $2, crypt($3, gen_salt('bf')), $4)
    RETURNING *
    `;

  try {
    if (!role_id) {
      const defaultRole = await getDefaultRole();

      if (!defaultRole && !role_id) {
        throw new Error("Couldn't find a default role.");
      }

      role_id = defaultRole.id;
    }

    const {
      rows: [account],
    } = await db.query(SQL, [username, email, password, role_id]);

    return account;
  } catch (error) {
    if (error.code === "23505") {
      throw new Error("Username or email already exists.");
    }

    throw error;
  }
}

/**
 *
 * @param id the id of the account
 * @param fields the update parameters
 *
 * @returns the updated account
 * @returns undefined if it can't be updated/found
 *
 */
export async function updateAccount(id, fields) {
  const updates = Object.entries(fields).filter(
    ([k, v]) => UPDATABLE_FIELDS.includes(k) && v !== undefined && v !== null
  );

  if (updates.length === 0) {
    throw new Error("There were no valid fields to update.");
  }

  const sets = updates.map(([key], i) =>
    key === "password"
      ? `password = crypt($${i + 2}, gen_salt('bf'))`
      : `${key} = $${i + 2}`
  );
  const values = updates.map(([_, value]) => value);

  const SQL = `
    UPDATE accounts
    SET ${sets.join(", ")}
    WHERE id = $1
    RETURNING *
    `;

  const {
    rows: [account],
  } = await db.query(SQL, [id, ...values]);

  return account || undefined;
}

/**
 *
 * @param id the id of the account
 *
 * @returns the account found
 * @returns undefined if it can't be found
 *
 */
export async function getAccountById(id) {
  const SQL = `
    SELECT
    accounts.*,
    row_to_json(roles) AS role
    FROM accounts
    JOIN roles ON accounts.role_id = roles.id
    WHERE accounts.id = $1
    `;

  const {
    rows: [row],
  } = await db.query(SQL, [id]);

  if (!row) return undefined;

  return row;
}

/**
 *
 * Fetches a paginated list of accounts from the database using cursor-based pagination.
 *
 * @param limit The maximum number of accounts to return.
 * @param cursor The account ID to start after; use null or 0 to start from the beginning.
 * @returns An array of the accounts found and the next cursor for the next page
 */
export async function getAccounts({ limit, page, searchField, searchValue }) {
  const whereClauses = [];
  const params = [limit];

  if (page) {
    params.push(page);
    whereClauses.push(`accounts.id > $${params.length}`);
  }

  if (
    searchField &&
    searchValue &&
    isValid(searchField) &&
    isValid(searchValue)
  ) {
    if (!ALLOWED_FIELDS.includes(searchField)) {
      throw new Error("Invalid search field");
    }

    params.push(`%${searchValue}%`);
    whereClauses.push(`accounts.${searchField} ILIKE $${params.length}`);
  }

  const SQL = `
    SELECT 
      accounts.*,
      row_to_json(roles) AS role
    FROM accounts
    JOIN roles ON accounts.role_id = roles.id
    ${whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : ""}
    ORDER BY accounts.id
    LIMIT $1
  `;

  const { rows } = await db.query(SQL, params);

  return {
    accounts: rows,
    nextPage: rows.length > 0 ? rows[rows.length - 1].id : null,
  };
}

/**
 *
 * @param email the email to query
 * @param password the password to query
 *
 * @returns the account found
 * @returns undefined if it can't be found or incorrect creditentials
 *
 */
export async function validateAccount({ email, password }) {
  const SQL = `
    SELECT 
    accounts.*,
    row_to_json(roles) AS role
    FROM accounts
    JOIN roles ON accounts.role_id = roles.id
    WHERE accounts.email = $1 AND accounts.password = crypt($2, accounts.password)
    `;

  const {
    rows: [row],
  } = await db.query(SQL, [email, password]);
  if (!row) return undefined;

  return row;
}

/**
 * @returns the jwt and account details
 */
export async function generateJWT(id) {
  const SQL = `
    UPDATE accounts
    SET jwt = $1
    WHERE id = $2
    RETURNING *
    `;
  const token = jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "1d" });

  const {
    rows: [account],
  } = await db.query(SQL, [token, id]);

  return { token, account };
}

/**
 * @returns the id of the account
 * @returns null if it's expired
 */
export async function validateJWT(token) {
  try {
    const verify = jwt.verify(token, process.env.JWT_SECRET);

    return verify.id;
  } catch (error) {
    return null;
  }
}
