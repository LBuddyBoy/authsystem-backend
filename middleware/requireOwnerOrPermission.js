/**
 * Allows the account that owns a resource, or one with the permission.
 * Use after requireAccount.
 *
 * @param getOwnerId reads the owner's account id from the request
 * @param permission lets other accounts through
 */
export default function requireOwnerOrPermission(getOwnerId, permission) {
  return (req, res, next) => {
    const isOwner = getOwnerId(req) === req.account.id;

    if (!isOwner && !req.account.role.permissions.includes(permission)) {
      return res.status(403).json("You are not authorized to do that.");
    }

    next();
  };
}
