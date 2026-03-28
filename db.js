import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

export async function openDB() {
  return open({
    filename: './historial.db', // base de datos local
    driver: sqlite3.Database
  });
}