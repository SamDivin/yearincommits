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

