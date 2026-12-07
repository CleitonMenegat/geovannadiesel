/* eslint-disable @typescript-eslint/no-explicit-any */
import * as XLSX from "xlsx";

export function loadXLSX(): Promise<any> {
  return Promise.resolve(XLSX);
}

