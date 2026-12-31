import argon2 from "argon2";
import { ApiError } from "../../shared/errors/application-error.js";
function requirePassword(password) {
  if (
    [...password].length < 12 ||
    Buffer.byteLength(password, "utf8") > 256 ||
    password.includes("\u0000")
  ) {
    throw new ApiError(
      400,
      "PASSWORD_POLICY",
      "Use a password of at least 12 characters and at most 256 bytes.",
    );
  }
  return password;
}
const options = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
};
// Bound resource use even if many distinct client addresses submit in parallel.
let active = 0;
export class PasswordBusyError extends ApiError {
  constructor() {
    super(
      503,
      "PASSWORD_SERVICE_BUSY",
      "Sign-in is temporarily busy. Try again.",
    );
  }
}
async function limited(work) {
  if (active >= 4) throw new PasswordBusyError();
  active++;
  try {
    return await work();
  } finally {
    active--;
  }
}
export const passwordService = {
  hash(password) {
    return limited(() => argon2.hash(requirePassword(password), options));
  },
  async verify(hash, password) {
    if (
      hash.length > 512 ||
      !/^\$argon2id\$v=19\$m=[1-9]\d*,t=[1-9]\d*,p=[1-9]\d*\$[A-Za-z0-9+/]{11,}\$[A-Za-z0-9+/]{22,}$/.test(
        hash,
      )
    )
      return false;
    const costs = /\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(hash);
    if (
      !costs ||
      Number(costs[1]) > 131072 ||
      Number(costs[2]) > 6 ||
      Number(costs[3]) > 4
    )
      return false;
    if (
      [...password].length < 12 ||
      Buffer.byteLength(password, "utf8") > 256 ||
      password.includes("\u0000")
    )
      return false;
    return limited(() => argon2.verify(hash, password));
  },
};
