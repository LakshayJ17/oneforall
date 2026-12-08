// Starter documents for the LaTeX editor.

export const ARTICLE = String.raw`\documentclass[11pt,a4paper]{article}
\usepackage{amsmath}
\usepackage{booktabs}

\title{A Short Introduction to \LaTeX}
\author{Ada Lovelace}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
This sample shows what the preview supports: sections, lists, inline and
displayed mathematics, numbered equations, tables and footnotes.
\end{abstract}

\section{Introduction}
\LaTeX{} is a document preparation system for high-quality typesetting.
It is used for scientific papers, theses and books.\footnote{Everything here is rendered in your browser.}
Text can be \textbf{bold}, \textit{italic}, \underline{underlined} or \texttt{monospaced}.

\section{Lists}
\begin{itemize}
  \item Unordered lists use \texttt{itemize}.
  \item They can be nested:
  \begin{enumerate}
    \item first numbered item,
    \item second numbered item.
  \end{enumerate}
\end{itemize}

\begin{description}
  \item[Theorem] A statement that has been proved.
  \item[Lemma] A smaller result used to prove a theorem.
\end{description}

\section{Mathematics}
Inline math such as $a^2 + b^2 = c^2$ sits within the text. Displayed
equations are centred:
\[
  \int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}.
\]
Numbered equations can be referenced, like Equation~\eqref{eq:euler}:
\begin{equation}
  e^{i\pi} + 1 = 0 \label{eq:euler}
\end{equation}
and aligned derivations:
\begin{align}
  (a+b)^2 &= (a+b)(a+b) \\
          &= a^2 + 2ab + b^2
\end{align}

\section{Tables}
Table~\ref{tab:results} summarises the measurements.
\begin{table}[h]
  \centering
  \begin{tabular}{lcr}
    \toprule
    Sample & Temperature (K) & Yield (\%) \\
    \midrule
    A & 293 & 81.2 \\
    B & 310 & 86.5 \\
    C & 335 & 90.1 \\
    \bottomrule
  \end{tabular}
  \caption{Yield at different temperatures.}
  \label{tab:results}
\end{table}

\subsection{Conclusion}
The quadratic formula $x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$ closes this example.

\end{document}
`;

export const LETTER = String.raw`\documentclass[11pt,a4paper]{article}

\begin{document}

\begin{flushright}
Jane Doe\\
12 High Street\\
Cambridge CB2 1TN\\
jane.doe@example.com\\[1em]
\today
\end{flushright}

\noindent
Dr.\ John Smith\\
Hiring Committee\\
Example University\\
London WC1E 6BT

\bigskip
\noindent Dear Dr.\ Smith,

\medskip
I am writing to apply for the position of Research Associate advertised on
your department's website. I recently completed my doctorate in applied
mathematics, where my thesis focused on numerical methods for partial
differential equations.

In my current role I have developed simulation software, published two
peer-reviewed articles and taught undergraduate courses in linear algebra.
I would welcome the opportunity to bring this experience to your group.

Thank you for considering my application. I look forward to hearing from you.

\bigskip
\noindent Yours sincerely,

\vspace{3em}
\noindent Jane Doe

\end{document}
`;

export const RESUME = String.raw`\documentclass[11pt,letterpaper]{article}
\usepackage[margin=0.8in]{geometry}

\begin{document}

\begin{center}
  {\Huge\bfseries Alex Morgan}\\[0.4em]
  alex.morgan@example.com \quad | \quad +1 555 0100 \quad | \quad github.com/alexm
\end{center}

\section*{Experience}
\textbf{Senior Software Engineer}, Northwind Labs \hfill 2021 -- present
\begin{itemize}
  \item Led a team of five building a data platform used by 2\,000 customers.
  \item Cut report generation time by 60\% with incremental caching.
\end{itemize}

\textbf{Software Engineer}, Contoso Ltd. \hfill 2017 -- 2021
\begin{itemize}
  \item Built the billing service handling \$4M in monthly transactions.
  \item Introduced automated testing, raising coverage from 35\% to 85\%.
\end{itemize}

\section*{Education}
\textbf{B.Sc.\ Computer Science}, University of Somewhere \hfill 2013 -- 2017\\
First-class honours. Thesis: \textit{Fast approximate string matching}.

\section*{Skills}
\begin{tabular}{@{}ll}
  \textbf{Languages:} & Python, TypeScript, Go, SQL \\
  \textbf{Tools:} & PostgreSQL, Docker, Kubernetes, Git \\
\end{tabular}

\end{document}
`;

export const TEMPLATES = [
  ['article', 'Article (math, lists, table)', ARTICLE],
  ['letter', 'Letter', LETTER],
  ['resume', 'Simple résumé', RESUME],
];
