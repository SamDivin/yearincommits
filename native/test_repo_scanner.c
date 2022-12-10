#include <assert.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>
#include "repo_scanner.c"

int main(void) {
    char tpl[] = "/tmp/yic_c17_test_XXXXXX";
    char *dir = mkdtemp(tpl);
    assert(dir != NULL);
