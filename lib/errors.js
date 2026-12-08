'use strict';
/* Galat yang aman ditampilkan ke pengguna (pesan tidak berisi rahasia). */
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}
module.exports = { ApiError };
