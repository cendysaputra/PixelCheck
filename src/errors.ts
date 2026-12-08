/** Base class for errors PixelCheck reports to the user without a stack trace. */
export class PixelCheckError extends Error {
  readonly hint?: string;

  constructor(message: string, hint?: string) {
    super(message);
    this.name = "PixelCheckError";
    this.hint = hint;
  }
}

export class ConfigError extends PixelCheckError {
  constructor(message: string, hint?: string) {
    super(message, hint);
    this.name = "ConfigError";
  }
}

export class FigmaError extends PixelCheckError {
  readonly status?: number;

  constructor(message: string, status?: number, hint?: string) {
    super(message, hint);
    this.name = "FigmaError";
    this.status = status;
  }
}

export class CaptureError extends PixelCheckError {
  constructor(message: string, hint?: string) {
    super(message, hint);
    this.name = "CaptureError";
  }
}
