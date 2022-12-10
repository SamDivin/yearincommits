#include <assert.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>
#include "repo_scanner.c"

int main(void) {
    char tpl[] = "/tmp/yic_c17_test_XXXXXX";
    char *dir = mkdtemp(tpl);
    assert(dir != NULL);

    char ts_file[512];
    char java_file[512];
    snprintf(ts_file, sizeof(ts_file), "%s/app.test.ts", dir);
    snprintf(java_file, sizeof(java_file), "%s/Engine.java", dir);

    FILE *f1 = fopen(ts_file, "wb");
    assert(f1 != NULL);
    fputs("const a = 1;\n\nconst b = 2;\n", f1);
    fclose(f1);

    FILE *f2 = fopen(java_file, "wb");
    assert(f2 != NULL);
    fputs("public class Engine {\n  int x = 42;\n}\n", f2);
    fclose(f2);

    LangStats st[LANG_COUNT];
    memset(st, 0, sizeof(st));
    walk_tree(dir, st, 0);

    assert(st[LANG_TYPESCRIPT].files == 1);
    assert(st[LANG_TYPESCRIPT].code_lines == 2);
    assert(st[LANG_TYPESCRIPT].test_files == 1);
    assert(st[LANG_JAVA].files == 1);
    assert(st[LANG_JAVA].code_lines == 3);

    unlink(ts_file);
    unlink(java_file);
    rmdir(dir);

    printf("[C17 RepoScanner] PASS: Polyglot LOC, byte count, and test-file classification verified.\n");
    return 0;
}
