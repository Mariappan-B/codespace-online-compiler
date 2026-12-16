import type { LanguageConfig, LanguageId } from '../types/compiler';

export const LANGUAGES: LanguageConfig[] = [
  {
    id: 'c',
    label: 'C',
    monacoLanguage: 'c',
    fileName: 'main.c',
    extension: 'c',
    compilerLabel: 'GCC 9.2',
    template: `#include <stdio.h>

int main(void) {
    printf("Hello, CodeSpace!\\n");
    return 0;
}
`,
  },
  {
    id: 'cpp',
    label: 'C++',
    monacoLanguage: 'cpp',
    fileName: 'main.cpp',
    extension: 'cpp',
    compilerLabel: 'G++ 9.2',
    template: `#include <iostream>
using namespace std;

int main() {
    cout << "Hello, CodeSpace!" << endl;
    return 0;
}
`,
  },
  {
    id: 'java',
    label: 'Java',
    monacoLanguage: 'java',
    fileName: 'Main.java',
    extension: 'java',
    compilerLabel: 'OpenJDK 13',
    template: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, CodeSpace!");
    }
}
`,
  },
  {
    id: 'python',
    label: 'Python 3',
    monacoLanguage: 'python',
    fileName: 'main.py',
    extension: 'py',
    compilerLabel: 'Python 3.8',
    template: `def main():
    print("Hello, CodeSpace!")


if __name__ == "__main__":
    main()
`,
  },
  {
    id: 'csharp',
    label: 'C#',
    monacoLanguage: 'csharp',
    fileName: 'Program.cs',
    extension: 'cs',
    compilerLabel: 'Mono .NET',
    template: `using System;

class Program {
    static void Main() {
        Console.WriteLine("Hello, CodeSpace!");
    }
}
`,
  },
];

export const LANGUAGE_MAP: Record<LanguageId, LanguageConfig> = LANGUAGES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<LanguageId, LanguageConfig>,
);

export function getLanguageConfig(id: LanguageId): LanguageConfig {
  return LANGUAGE_MAP[id] ?? LANGUAGES[0];
}

