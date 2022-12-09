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

    st->files += 1;
    if (is_test_filename(filename)) {
        st->test_files += 1;
    }

    int ch;
    int line_has_nonspace = 0;
    uint64_t bytes = 0;
    uint64_t nonblank_lines = 0;

    while ((ch = fgetc(fp)) != EOF) {
        bytes++;
        if (ch == '\n') {
            if (line_has_nonspace) {
                nonblank_lines++;
                line_has_nonspace = 0;
            }
        } else if (!isspace((unsigned char)ch)) {
            line_has_nonspace = 1;
        }
    }
    if (line_has_nonspace) {
        nonblank_lines++;
    }

    st->bytes += bytes;
    st->code_lines += nonblank_lines;
    fclose(fp);
}

static void walk_tree(const char *dir_path, LangStats stats[LANG_COUNT], int depth) {
    if (depth > 10) return;
    DIR *dir = opendir(dir_path);
    if (!dir) return;

    struct dirent *entry;
    char child[2048];

    while ((entry = readdir(dir)) != NULL) {
        if (is_excluded_dir(entry->d_name)) continue;

        int n = snprintf(child, sizeof(child), "%s/%s", dir_path, entry->d_name);
        if (n <= 0 || (size_t)n >= sizeof(child)) continue;

        struct stat sb;
        if (lstat(child, &sb) != 0) continue;

        if (S_ISDIR(sb.st_mode)) {
            walk_tree(child, stats, depth + 1);
