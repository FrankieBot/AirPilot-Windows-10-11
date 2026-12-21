"""Which windows AirPilot Live treats as delicate. Only text here: no Windows, no real program or title is read."""
import json
import unittest
from pathlib import Path

from desktop import live_places as places


class KindTest(unittest.TestCase):
    def kinds(self, cases):
        return [(app, title, places.kind(app, title)) for app, title in cases]

    def expect(self, kind, cases):
        self.assertEqual(self.kinds(cases), [(app, title, kind) for app, title in cases])

    def test_ordinary_programs_need_no_review(self):
        self.expect("", (
            ("notepad.exe", "Sin título: Bloc de notas"), ("chrome.exe", "Receta de mofongo - Google Chrome"),
            ("capcut.exe", "CapCut"), ("explorer.exe", ""), ("EXCEL.EXE", "Presupuesto.xlsx - Excel"),
            ("code.exe", "live_loop.js - airpilot - Visual Studio Code")))

    def test_a_console_is_recognised_by_its_program(self):
        self.expect("terminal", (
            ("cmd.exe", ""), ("powershell.exe", "x"), ("pwsh.exe", ""), ("WindowsTerminal.exe", "Notas"),
            ("conhost.exe", ""), ("OpenConsole.exe", ""), ("wsl.exe", ""), ("powershell_ise.exe", ""), ("putty.exe", "")))

    def test_a_console_hosted_by_another_program_is_recognised_by_its_title(self):
        self.expect("terminal", (
            ("otro.exe", "Administrador: Símbolo del sistema"), ("otro.exe", "Command Prompt"),
            ("otro.exe", "Windows PowerShell"), ("otro.exe", "Administrador: Windows PowerShell")))

    def test_windows_administration_tools(self):
        self.expect("system", (
            ("regedit.exe", ""), ("mmc.exe", "Servicios"), ("Taskmgr.exe", ""), ("msconfig.exe", ""),
            ("otro.exe", "Editor del Registro"), ("otro.exe", "Registry Editor")))

    def test_password_managers_and_wallets(self):
        self.expect("vault", (
            ("1Password.exe", ""), ("KeePassXC.exe", "claves.kdbx"), ("Bitwarden.exe", ""), ("electrum-4.5.2.exe", ""),
            ("Ledger Live.exe", ""), ("chrome.exe", "Bitwarden Web Vault - Google Chrome"),
            ("otro.exe", "Administrador de credenciales")))

    def test_banks_payments_and_trading(self):
        self.expect("money", (
            ("chrome.exe", "Mi Banco Online - Banco Popular de Puerto Rico - Google Chrome"),
            ("msedge.exe", "PayPal: Resumen"), ("firefox.exe", "Coinbase - Buy & Sell Bitcoin"),
            ("terminal64.exe", "12345678 - MetaQuotes-Demo"), ("chrome.exe", "Online Banking | Sign Off"),
            ("chrome.exe", "Transferencias entre cuentas"), ("chrome.exe", "Checkout - Tienda"),
            ("chrome.exe", "Pagos pendientes"), ("chrome.exe", "EURUSD 1.08 - TradingView")))

    def test_sign_in_and_password_screens(self):
        self.expect("signin", (
            ("chrome.exe", "Iniciar sesión: Cuentas de Google"), ("msedge.exe", "Sign in to GitHub · GitHub"),
            ("chrome.exe", "Cambiar contraseña"), ("chrome.exe", "Log in | Ejemplo"), ("otro.exe", "Verificación en dos pasos")))

    def test_capitals_and_accents_do_not_matter(self):
        self.expect("signin", (("chrome.exe", "INICIAR SESION"), ("chrome.exe", "Contrasena nueva")))
        self.expect("money", (("chrome.exe", "BANCO"),))

    def test_a_word_inside_another_word_does_not_count(self):
        self.expect("", (
            ("chrome.exe", "Embankment walk - Maps"), ("chrome.exe", "Riverbank trail - Maps"), ("chrome.exe", "Fotos de la pagoda"),
            ("chrome.exe", "Los bancos de arena"), ("winword.exe", "Carta de recomendación.docx")))

    def test_a_program_windows_would_not_name_is_reviewed_too(self):
        self.expect("unknown", ((None, "Notas"), ("", ""), (None, None)))

    def test_the_most_delicate_reading_wins(self):
        self.assertEqual(places.kind("powershell.exe", "PayPal"), "terminal")
        self.assertEqual(places.kind("regedit.exe", "Iniciar sesión"), "system")
        self.assertEqual(places.kind("chrome.exe", "Iniciar sesión - Banco"), "money")

    def test_the_kinds_are_the_ones_live_knows_how_to_explain(self):
        contract = json.loads((Path(__file__).parent / "live-contract.json").read_text(encoding="utf-8"))
        self.assertEqual(list(places.KINDS), contract["places"]["kinds"])


if __name__ == "__main__":
    unittest.main()
