---
title: "Notes on Predicting Task Difficulty"
date: 2026-12-18
summary: "Can we estimate how difficult a task is prior to solver rollouts?"
description: "Can we estimate how difficult a task is prior to solver rollouts?"
thumb: "sisyphus-print.jpg"
links:
  - name: "paper"
    url: "https://arxiv.org/abs/2608.05797"
  - name: "data"
    url: "https://huggingface.co/datasets/Andromede-AI/messier"
---

![Sisyphus, print by Jan Mesker after Antonio Zanchi](sisyphus-print-wide.jpg "Jan Mesker, after Antonio Zanchi, *Sisyphus*, c. 1877–1890. [Rijksmuseum](http://hdl.handle.net/10934/RM0001.collect.153752), Amsterdam.")

*We started writing these notes while trying to turn a rough intuition into something more concrete. They’ve since been polished a little in the hope of getting more people thinking about the problem. Some of the ideas made it into the [paper](https://arxiv.org/abs/2608.05797), some evolved along the way, and others remain unexplored.*

## The difficulty with difficulty

While we were working on creating environments and tasks for both web and tool use agents, one particular problem kept recurring: it was extremely difficult to create difficult tasks! Unlike single-turn QA, interactive tasks involve sequential decision-making, where errors can compound. This is an important problem that many researchers and companies are struggling to overcome.

Say we wanted to train an agent. There is presumably little to be gained from giving it tasks it has already mastered, and perhaps just as little from giving it tasks well beyond its reach. This is reminiscent of Vygotsky’s [zone of proximal development](https://en.wikipedia.org/wiki/Zone_of_proximal_development). **How, then, would we go about selecting tasks of appropriate difficulty?** The problem is that there is no simple way to tell how difficult a task is. One typically incurs a considerable cost by having humans or agents attempt the tasks, or sacrifices estimation accuracy by relying on cheap proxies. Ideally, we would like something that is both cheap and accurate.

There are a few properties that we are interested in measuring when it comes to RL environments and tasks, especially when they are automatically generated. The goal of this work is to identify better ways of measuring empirical difficulty and, potentially, contamination as one of the factors behind it. The notion of "better" is somewhat fuzzy, as it implies a point of comparison. To clear it up, we will take a look at common ways of measuring difficulty, think about their problems, and subsequently identify ideas to solve them (at least partially).

**Difficulty.** We could consider one of the gold standards for measuring difficulty to be the time needed for a human expert to complete a task (see METR's [Measuring AI Ability to Complete Long Software Tasks](https://arxiv.org/abs/2503.14499)). However, this approach does not really scale as it relies on human effort. Instead, we can consider it a gold standard that we aim to approximate. But is this really the gold standard or is it a proxy for something else? And what is "something else"? The answer to the first question is that it is a proxy, where a human serves as the reference point and the effort exerted is represented by the time taken to complete the task. That makes it slippery, as it depends heavily on who is doing the task. Even if we set individual differences aside, two tasks that take a human the same amount of time might differ a lot in how difficult they are for an agent, as METR themselves [point out](https://arxiv.org/pdf/2503.14499#page=6) (see also [Tracking Difficulty with Feature Portfolios](https://www.lesswrong.com/posts/BfhyJFyMGZL3ughc4/tracking-difficulty-with-feature-portfolios) for a discussion on this). For the second question, we can think of "something else" as the mysterious construct we call difficulty: it is abstract and relative to a reference point or population. As a side note, recent research ([BRIDGE](https://mcgill-nlp.github.io/BRIDGE/)) shows some interesting connections between these two questions. Either way, using humans is expensive, and we want something cheaper. We are aware of two alternatives:

- **Proxy 1:** You run each task and record its pass@k, or any other metric you have defined. Because you are running multiple agents over the tasks, you end up with multiple pass@k values for each task. Then aggregate them, for example, by taking the maximum pass@k per task. Finally, define buckets such as “easy”, “medium” and “hard”, each with its own threshold over the metric you are computing. For example:
  $$
  \operatorname{difficulty}(t)=
  \begin{cases}
  \text{hard} & 0 \leq s_t < 0.2 \\
  \text{medium} & 0.2 \leq s_t < 0.6 \\
  \text{easy} & 0.6 \leq s_t \leq 1
  \end{cases}
  $$
  where $s_t$ is the aggregated pass@k for task $t$. The problem with this proxy is that it requires large amounts of resources (compute and time, especially for long-horizon tasks) as it needs scores, which are only obtainable if we run rollouts.

- **Proxy 2:** Alternatively, you can approximate difficulty by counting the number of steps needed to complete a task. For example, in tool-use environments, if $T_1$ took 20 tool calls on average across successful attempts, and $T_2$ took 50, we might say that $T_2$ is more difficult. Similarly, we could bucketize tasks based on this metric. If we have full access to the task and environment, it can be calculated from the reference solution; if not, rollouts are needed to estimate it and we are back at square one. However, it is questionable how accurate this proxy is. Consider a task with 100 steps, all of which perform the same action. It is certainly harder than a task that requires the same action for only 50 steps (Sisyphus would agree). However, it is unclear whether it is harder than a task requiring 20 steps of complex dependencies and problem solving.

Both approaches come with some pretty disappointing caveats, and we are looking for something better in terms of both accuracy and computational efficiency. In other words, we would like an inexpensive approximation and a task-local notion of difficulty that lets us predict whether a task is likely to be easy or hard prior to spending large amounts of compute. If successful, we could calibrate task difficulty at generation time and make training more efficient through curriculum learning.

**Contamination.** One possible reason why benchmarks are easily saturated without us noticing a corresponding qualitative improvement is contamination. Intuitively, contamination is supposed to play a significant part in difficulty. An anthropomorphic analogy: when we, as humans, are given a task that we have not seen before, we might be surprised (the setting in which we see the information is novel), potentially making the task harder. If, on the other hand, we had seen the same task before and knew its solution, we would probably find it trivial.

## Methodology

What follows is a conceptual overview of how to move towards solving these problems. We describe 1) how to estimate the mysterious notion of difficulty from existing rollouts, and 2) some ideas for features (cheap, available without rollouts) that a model can be trained on to predict this estimate for previously unseen tasks.

### Stage 1: Constructing the difficulty target

But why not simply use the pass rate from before? Say we have two tasks, $T_1$ and $T_2$, both with a pass rate of 50%. What if our strongest agents attempted $T_1$ and our weakest attempted $T_2$? Intuitively, we would say that $T_1$ is more difficult. But how do we know which agents are more capable in the first place? Presumably, by looking at the difficulty of the tasks they can solve. Aha, we seem to be going in circles...

Luckily, as long as agents and tasks overlap enough, we can estimate both quantities simultaneously using Item Response Theory (IRT). IRT is a psychometric framework that models how an individual's response to a test item depends on both their underlying traits (e.g., ability, knowledge, anxiety) and the properties of the item itself (e.g., difficulty, discrimination). In our case, the "individual" is the agent, and the "test items" are the tasks. Consider the input to be an agent-task matrix:

$$
Y =
\begin{array}{r|ccccc}
 & \text{task 1} & \text{task 2} & \text{task 3} & \text{task 4} & \text{task 5} \\
\hline
\text{agent 1} & 1 & 0 & x & 0 & 1 \\
\text{agent 2} & 1 & x & 0 & x & 0 \\
\text{agent 3} & x & 1 & 0 & 0 & 1 \\
\text{agent 4} & 1 & 0 & x & 1 & x
\end{array}
$$

where $1$ denotes success, $0$ denotes failure, and $x$ denotes a missing evaluation. Each row is a unique agent configuration (say, Claude Sonnet 4.5 running in Claude Code), and each column is a unique task. Luckily, we have already collected the necessary data (see [Messier](https://huggingface.co/datasets/Andromede-AI/messier)). Other datasets may exist by the time you read this, and perhaps they can be combined. The first thing to notice is that the matrix will likely be sparse, as not every agent is evaluated on every task (roughly 5-10% filled). The second thing to note is that we want to model the following (also known as the [Rasch model](https://en.wikipedia.org/wiki/Rasch_model)):

$$
P(Y_{ij}=1 \mid \theta_i,\beta_j)
= \sigma(\theta_i-\beta_j)
= \frac{1}{1+e^{-(\theta_i-\beta_j)}}
$$

where we aim to learn two sets of _scalars_: $\theta_i$, representing agent capability (one per agent), and $\beta_j$, representing task difficulty (one per task). This is somewhat similar to matrix factorization, with the difference being that the latent quantities interact through a scalar difference rather than a dot product. Why would these parameters represent difficulty? Because of how the model is defined. Think about these three cases:


$$
\begin{alignedat}{2}
\theta_i = \beta_j &\implies \text{capability} = \text{difficulty} &\quad P(Y_{ij}{=}1) &= 0.5 \\
\theta_i > \beta_j &\implies \text{capability} > \text{difficulty} &\quad P(Y_{ij}{=}1) &> 0.5 \\
\theta_i < \beta_j &\implies \text{capability} < \text{difficulty} &\quad P(Y_{ij}{=}1) &< 0.5
\end{alignedat}
$$


![Probability of success under the Rasch model.](irt-success-probability.svg)

So, just by predicting 1s (successes) and 0s (failures), we are going to learn the scalars, which will represent the overall capability of an agent and the overall difficulty of a task. When we say _overall_, we really mean overall. That means the scalar might absorb difficulty in its intended meaning, feasibility, contamination, and some noise. The same goes for capability: capability in its intended meaning, scaffold effectiveness, and some noise. The next step would be to consider what we are interested in (difficulty, contamination, feasibility of a task) and see how much of it we can explain through the learned $\beta_j$. Or perhaps some more expressive model can be used and its resulting geometry can be analyzed (for instance, matrix factorization) to find the constructs we want - note that more data will probably be required as the number of parameters will grow. We leave this as food for thought.

"But $\beta$ is an estimate that probably has some noise, and you want to train something to estimate an estimate?" This is a fair point! Difficulty is not something we can observe directly, but the least we can do is try to estimate it. Psychometrics has the same issue, and yet IRT has been used extensively there and has proven useful. Also, we can account for some of that noise. If we fit the model with a prior over capabilities and difficulties (for example, through variational inference), each $\beta_j$ comes with an estimate of its uncertainty. We can then decide to give less weight to the more uncertain estimates (e.g., the ones based on a handful of observations).

You might be thinking, "But how does this make sense? It's not like we would have the 0s and 1s. For that, you would have to run rollouts." That's the neat thing — we don't! The entire point of Stage 1 is to build the targets using *existing rollout data*, and plenty already exists on the internet. A regression model would then be used at inference time to predict difficulty for new tasks (expanded in Stage 2 below). So think about Stage 1 as data annotation.

Something else to consider: capability for models could be hierarchical, as Claude Sonnet 4.6 is not completely independent of Claude Sonnet 4.5. Perhaps we can draw some predictive power from the company and/or model family. This might help alleviate the sparsity problem of the matrix, as related models could share statistical strength without us having to treat them as identical. [Agent Psychometrics](https://arxiv.org/abs/2604.00594) (Ge et al.) first introduced this idea, where an agent's ability is split into an LLM part and a scaffold part.

### Stage 2: Predicting difficulty

Given some cheap features as input, we want to predict $\beta$ (the scalar target we built in Stage 1). This is a classical regression problem, so the main research problem is finding a feature set that makes the prediction both cheap and accurate. Simple baselines could include the length of the text, the date, or an LLM judge rating difficulty on a Likert (or other) scale. Slightly more complex features could be metadata and embeddings. We actually overlooked the LLM judge baseline in our paper, blinded by the pursuit of things we found more interesting. One of those, related to the human analogy above, is surprisal, which we explore here. The problem is still very much open. Even the features in our paper, which include a slightly more sophisticated version of the one below, are not predictive enough (Spearman's $\rho$ of 0.40 on seen versus 0.23 on unseen benchmarks). So take this as an invitation to think about the problem with us, as that is our main goal here.

The idea is to use the log probabilities assigned by $N$ open-weight models to the task description. If the description contains unfamiliar information, we might expect the probabilities assigned to its tokens to be lower (the context is surprising; recall the human analogy from before). We can quantify this through mean token surprisal:

$$
s(m,t) =
-\frac{1}{L_m}
\sum_{\ell=1}^{L_m}
\log p_m(x_\ell \mid x_{<\ell})
$$

where $x_1,\ldots,x_{L_m}$ is the task description tokenized by model $m$, and $p_m(x_\ell \mid x_{<\ell})$ is the probability the model assigns to token $x_\ell$ given the preceding context. As features, we can then keep a vector of size $N$ for each task:

$$
\mathbf{s}(t) =
\big[s(m_1,t),s(m_2,t),\ldots,s(m_N,t)\big]
$$

Because each of these models is different (different vocabularies, architectures, tokenizers, training procedures, etc.), we might want to normalize these values to make them more comparable. One way is min-max normalization:

$$
\tilde{s}(m,t) = \frac{s(m,t) - s_{\min}(m)}{s_{\max}(m) - s_{\min}(m)}.
$$

We could simply take the minimum and maximum observed surprisal for each model across the training set. Ideally, though, we would like our reference points to be independent of the particular collection of tasks we happen to have. Since surprisal is lower-bounded by zero, we can take $s_{\min}(m)=0$. But what is the maximum? A natural first guess is a model that is completely clueless, meaning it assigns a uniform distribution over its vocabulary $\mathcal{V}_m$. The surprisal of any token would then be $\log|\mathcal{V}_m|$. However, a model can be confidently wrong, which is worse than being clueless. Alternatively, we could run a few sequences of random tokens (gibberish) through the model and use their mean surprisal. Which one works better is a matter of experimentation. To illustrate this feature, consider the following hypothetical cases:

| Normalized surprisal across models | Interpretation |
| --- | --- |
| $[\underset{m_1}{0.09}, \underset{m_2}{0.10}, \underset{m_3}{0.09}, \underset{m_4}{0.10}, \underset{m_5}{0.10}]$ | **Low mean, low variance.** The task description is predictable across models, potentially indicating familiarity. |
| $[\underset{m_1}{0.09}, \underset{m_2}{0.17}, \underset{m_3}{0.13}, \underset{m_4}{0.26}, \underset{m_5}{0.16}]$ | **Higher variance.** Some models find the task description more surprising than others, potentially indicating uneven exposure. |
| $[\underset{m_1}{0.45}, \underset{m_2}{0.48}, \underset{m_3}{0.44}, \underset{m_4}{0.49}, \underset{m_5}{0.46}]$ | **High mean, low variance.** The task description is surprising across models, potentially indicating greater difficulty. |

These are, of course, intuitions. Linguistic surprise does not necessarily translate into difficulty, but perhaps there is enough of a relationship between the two to make it a useful predictive feature. To get a feeling for what the raw values actually look like, we measured mean token surprisal under OLMo-1B over a few categories of short prompts, with random-token strings as a control. The results are shown below. Interestingly, mean surprisal is lowest for code. But how much of this can be attributed to familiarity, and how much to the syntactic constraints of the language itself?

![Mean token surprisal under OLMo-1B across prompt categories. Bars show means over five prompts per category, and error bars show standard deviations.](olmo-surprisal.svg)

Surprisal also relates closely to information theory. By using open-weight models, we are implicitly making use of information encoded in the data the companies trained their models on, potentially including data from RL environments. If two models have significant correlations in their surprisal patterns for some class of tasks, environments, or benchmarks, perhaps this tells us something about similarities in their training data or the processes used to generate said data.

Another feature that could be explored is mutual information between the task description and the verifier (or some representation of the desired solution). If the information needed to solve a task is mostly contained in the question, it might be easier. If solving the task requires knowledge or information collected through interaction with the environment, then it might be harder.


### Unexplained difficulty, contamination, and feasibility

Let’s yield to our excitement and impatience a little and get ahead of ourselves. Say we succeed in finding a set of features that allows us to predict the difficulty of previously unseen tasks reasonably well, at least according to some regression metrics. What can we learn from the cases where the predictions of this regression model are wrong?

Consider a holdout set of tasks for which the predicted $\hat{\beta}$ differs considerably from the empirical $\beta$ obtained through rollouts and IRT. In a way, these represent two different sources of information. In the first one (the prediction), we have encoded the knowledge of the available data up to now, and we skip the interaction with the environment, hoping that it is sufficiently represented. This is the primary reason why it is considered cheap. In the second one (the actual rollouts), the interaction did happen, so we have information that the prediction never had access to. This causes a divide in information that we might exploit. Assuming that this information is not already encoded in the features, we can interpret the difference

$$
r_j = \beta_j - \hat{\beta}_j
$$

as the unexplained difficulty.

If a task is contaminated, models might do better on it than the features suggest they should. So $\beta_j$ is lower than $\hat{\beta}_j$, and the residual is negative. Now look at which tasks have large negative residuals and high cross-model surprisal variance. High variance means that some models found the instruction much more surprising than others. Could this, in combination with an unexpectedly low difficulty, be a signature of contamination? (See also [Li, 2023](https://arxiv.org/abs/2309.10677) for a related idea in static benchmarks.)

On the other hand, if a task is infeasible, models might do worse on it than the features suggest, so $\beta_j$ is higher than $\hat{\beta}_j$, and the residual is positive. For example, the environment might be broken, or the verifier might reject correct solutions.

So, instead of treating the residuals purely as errors, we could investigate whether they reveal properties of the task or its environment that our features do not account for.

## Some connections (with a hint of speculation)

As you are reading this, some professor somewhere is putting together an exam and wondering whether that last question is a bit too difficult. Imagine we could provide them with a tool that predicts the difficulty of each question. That would certainly help the professor (the students, less so).

Such a tool might rely on information about what happens in the brain when a human is presented with a task. There are already some interesting ways of approximating aspects of this. One is pupillometry, as pupil dilation often increases with mental effort ([Hess and Polt, 1964](https://doi.org/10.1126/science.143.3611.1190)) and working memory load ([Kahneman and Beatty, 1966](https://doi.org/10.1126/science.154.3756.1583)). It is relatively inexpensive, but sensitive to lighting, fatigue, emotion, and individual differences. Another is EEG, where electrical brain activity can provide signals related to workload, attention, fatigue, and confusion. Typical signals include changes in theta and alpha bands ([Gevins et al., 1997](https://doi.org/10.1093/cercor/7.4.374)). And then there are other possibilities, such as fMRI ([Braver et al., 1997](https://doi.org/10.1006/nimg.1996.0247)) and friends.

Perhaps studying this question with AI agents gives us a simplified problem from which some of the findings could eventually be transferred to the human domain as well. In our case, we have direct access to the internal activations and probability distributions of models, whereas for humans we have to rely on measuring instruments to approximate internal processes. We wonder how much we could learn about the nature of difficulty itself by studying it in systems that we can observe so directly.
