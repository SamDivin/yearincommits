CC ?= gcc
CFLAGS := -O3 -std=c17 -D_POSIX_C_SOURCE=200809L -Wall -Wextra -Werror -pedantic
BIN_DIR := ../native_bin

.PHONY: all test clean

all: $(BIN_DIR)/repo_scanner $(BIN_DIR)/test_repo_scanner

$(BIN_DIR)/repo_scanner: repo_scanner.c
	mkdir -p $(BIN_DIR)
	$(CC) $(CFLAGS) -DSTANDALONE_CLI repo_scanner.c -o $(BIN_DIR)/repo_scanner

$(BIN_DIR)/test_repo_scanner: test_repo_scanner.c repo_scanner.c
	mkdir -p $(BIN_DIR)
	$(CC) $(CFLAGS) test_repo_scanner.c -o $(BIN_DIR)/test_repo_scanner

test: all
	$(BIN_DIR)/test_repo_scanner

clean:
	rm -f $(BIN_DIR)/repo_scanner $(BIN_DIR)/test_repo_scanner
