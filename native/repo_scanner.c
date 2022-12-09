#include <ctype.h>
#include <dirent.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

typedef enum {
    LANG_TYPESCRIPT = 0,
    LANG_C = 1,
    LANG_CPP = 2,
    LANG_JAVA = 3,
    LANG_PYTHON = 4,
    LANG_SQL = 5,
    LANG_WEB = 6,
    LANG_COUNT = 7
} LangKind;

#ifdef STANDALONE_CLI
static const char *LANG_NAMES[LANG_COUNT] = {
    "TypeScript",
    "ISO_C17",
    "ISO_CPP20",
    "Java_11",
    "Python_3",
    "PostgreSQL_SQL",
    "CSS_HTML"
};
#endif

typedef struct {
    uint64_t files;
    uint64_t code_lines;
    uint64_t bytes;
    uint64_t test_files;
} LangStats;

static int ends_with(const char *str, const char *suffix) {
    size_t len_s = strlen(str);
    size_t len_suf = strlen(suffix);
    if (len_suf > len_s) return 0;
    return strcmp(str + len_s - len_suf, suffix) == 0;
}

static int classify_file(const char *filename, LangKind *out_kind) {
    if (strcmp(filename, "bundle.js") == 0 || strcmp(filename, "package-lock.json") == 0) {
        return 0;
    }
    if (ends_with(filename, ".ts") || ends_with(filename, ".tsx")) {
        *out_kind = LANG_TYPESCRIPT;
        return 1;
    }
    if (ends_with(filename, ".c") || ends_with(filename, ".h")) {
        *out_kind = LANG_C;
        return 1;
    }
    if (ends_with(filename, ".cpp") || ends_with(filename, ".hpp")) {
        *out_kind = LANG_CPP;
        return 1;
    }
    if (ends_with(filename, ".java")) {
        *out_kind = LANG_JAVA;
        return 1;
    }
    if (ends_with(filename, ".py")) {
        *out_kind = LANG_PYTHON;
        return 1;
    }
    if (ends_with(filename, ".sql")) {
        *out_kind = LANG_SQL;
        return 1;
    }
    if (ends_with(filename, ".css") || ends_with(filename, ".html")) {
        *out_kind = LANG_WEB;
        return 1;
    }
    return 0;
}

static int is_excluded_dir(const char *dname) {
    return strcmp(dname, ".") == 0 ||
           strcmp(dname, "..") == 0 ||
           strcmp(dname, ".git") == 0 ||
           strcmp(dname, "node_modules") == 0 ||
           strcmp(dname, "dist") == 0 ||
           strcmp(dname, "coverage") == 0 ||
           strcmp(dname, "native_bin") == 0 ||
           strcmp(dname, "java_bin") == 0;
}

static int is_test_filename(const char *name) {
    return strstr(name, ".test.") != NULL ||
           strncmp(name, "test_", 5) == 0 ||
           strncmp(name, "Test", 4) == 0;
}

static void count_file_metrics(const char *filepath, const char *filename, LangStats *st) {
    FILE *fp = fopen(filepath, "rb");
    if (!fp) return;
