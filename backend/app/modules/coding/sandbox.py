import os
import subprocess
import sys
import tempfile
from dataclasses import dataclass

from app.core.config import get_settings


@dataclass
class SandboxResult:
    status: str  # passed, failed, error, timeout, unsupported
    stdout: str
    stderr: str
    timed_out: bool = False


def execute_python_isolated(code: str, stdin_data: str) -> SandboxResult:
    """
    Execute learner Python code in a separate isolated Python subprocess (-I flag),
    with a clean temporary directory, stripped environment, and strict timeout.
    NOTE: For production multi-tenant deployments, wrap this in a container/Firecracker sandbox.
    """
    settings = get_settings()
    timeout = max(1, min(10, settings.sandbox_timeout_seconds))

    with tempfile.TemporaryDirectory(prefix="learnflow_sbx_") as tmpdir:
        script_path = os.path.join(tmpdir, "solution.py")
        with open(script_path, "w", encoding="utf-8") as f:
            f.write(code)

        safe_env = {
            "PYTHONIOENCODING": "utf-8",
            "PYTHONDONTWRITEBYTECODE": "1",
        }
        try:
            proc = subprocess.run(
                [sys.executable, "-I", "-B", script_path],
                input=stdin_data,
                capture_output=True,
                text=True,
                timeout=timeout,
                cwd=tmpdir,
                env=safe_env,
            )
            stdout = (proc.stdout or "")[:8000]
            stderr = (proc.stderr or "")[:4000]
            if proc.returncode != 0:
                return SandboxResult(status="error", stdout=stdout, stderr=stderr)
            return SandboxResult(status="passed", stdout=stdout, stderr=stderr)
        except subprocess.TimeoutExpired:
            return SandboxResult(
                status="timeout",
                stdout="",
                stderr=f"Execution timed out after {timeout}s limit.",
                timed_out=True,
            )
        except Exception as exc:
            return SandboxResult(status="error", stdout="", stderr=f"Sandbox error: {exc}")


EXT_MAP = {
    "python": "solution.py",
    "javascript": "solution.js",
    "typescript": "solution.ts",
    "cpp": "solution.cpp",
    "java": "Solution.java",
    "go": "main.go",
    "sql": "query.sql",
    "html": "index.html",
    "css": "styles.css",
}


def execute_terminal_command(
    command: str,
    code: str,
    language: str = "python",
    stdin_data: str = "",
) -> SandboxResult:
    """
    Execute scoped terminal commands inside an isolated temporary workspace
    containing the learner's active editor file.
    """
    import shlex

    settings = get_settings()
    timeout = max(1, min(10, settings.sandbox_timeout_seconds))
    raw = (command or "").strip()
    if not raw:
        return SandboxResult(status="passed", stdout="", stderr="")

    try:
        tokens = shlex.split(raw)
    except ValueError as exc:
        return SandboxResult(status="error", stdout="", stderr=f"Parse error: {exc}")

    cmd = tokens[0].lower()
    args = tokens[1:]
    filename = EXT_MAP.get(language, "solution.txt")

    if cmd == "help":
        return SandboxResult(
            status="passed",
            stdout=(
                "LearnFlow Isolated Terminal Commands:\n"
                "  python solution.py     Run active Python file\n"
                "  python -c \"...\"        Run inline Python snippet\n"
                "  python --version       Show sandbox Python version\n"
                "  ls / dir               List files in isolated workspace\n"
                "  cat <filename>         Inspect active workspace file\n"
                "  clear                  Clear terminal output\n"
            ),
            stderr="",
        )

    with tempfile.TemporaryDirectory(prefix="learnflow_term_") as tmpdir:
        file_path = os.path.join(tmpdir, filename)
        with open(file_path, "w", encoding="utf-8") as f:
            f.write(code or "")

        if cmd in {"ls", "dir"}:
            files = sorted(os.listdir(tmpdir))
            return SandboxResult(status="passed", stdout="\n".join(files), stderr="")

        if cmd == "cat":
            target = os.path.basename(args[0]) if args else filename
            target_path = os.path.join(tmpdir, target)
            if not os.path.isfile(target_path):
                return SandboxResult(status="error", stdout="", stderr=f"cat: {target}: No such file")
            with open(target_path, "r", encoding="utf-8") as f:
                return SandboxResult(status="passed", stdout=f.read(), stderr="")

        if cmd in {"python", "python3", "py"}:
            safe_env = {
                "PYTHONIOENCODING": "utf-8",
                "PYTHONDONTWRITEBYTECODE": "1",
            }
            if args == ["--version"] or args == ["-V"]:
                py_args = [sys.executable, "--version"]
            elif len(args) >= 2 and args[0] == "-c":
                py_args = [sys.executable, "-I", "-B", "-c", " ".join(args[1:])]
            else:
                target = os.path.basename(args[0]) if args else filename
                target_path = os.path.join(tmpdir, target)
                if not os.path.isfile(target_path):
                    return SandboxResult(status="error", stdout="", stderr=f"python: can't open file '{target}'")
                if not target.endswith(".py"):
                    return SandboxResult(
                        status="error",
                        stdout="",
                        stderr=f"python: '{target}' is not a Python file. Switch language to Python 3 to run it.",
                    )
                py_args = [sys.executable, "-I", "-B", target_path]

            try:
                proc = subprocess.run(
                    py_args,
                    input=stdin_data,
                    capture_output=True,
                    text=True,
                    timeout=timeout,
                    cwd=tmpdir,
                    env=safe_env,
                )
                return SandboxResult(
                    status="passed" if proc.returncode == 0 else "error",
                    stdout=(proc.stdout or "")[:8000],
                    stderr=(proc.stderr or "")[:4000],
                )
            except subprocess.TimeoutExpired:
                return SandboxResult(
                    status="timeout",
                    stdout="",
                    stderr=f"Command timed out after {timeout}s.",
                    timed_out=True,
                )

        return SandboxResult(
            status="error",
            stdout="",
            stderr=f"Command '{cmd}' is not enabled in the isolated LearnFlow terminal. Type 'help' for supported commands.",
        )
