// Placeholder data for the page layout. Step 4 of the workbench plan replaces it with the API.
export const SAMPLE_PROBLEMS = [
    {
        id: 1,
        title: 'Binary search',
        difficulty: 'Easy',
        topics: ['Arrays', 'Search'],
        status: 'Started',
        summary: 'You get a list of whole numbers in ascending order and a target. Return the position of the target, or -1 if the list does not contain it. Halve the part you still have to search in every step, instead of looking at each number.',
        examples: [
            { input: 'items = [2, 5, 8, 12], target = 8', output: '2' },
            { input: 'items = [2, 5, 8, 12], target = 3', output: '-1' },
        ],
        starter: {
            python: 'def binary_search(items: list[int], target: int) -> int:\n    # Your solution\n    return -1\n',
            javascript: '/**\n * @param {number[]} items\n * @param {number} target\n * @returns {number}\n */\nfunction binarySearch(items, target) {\n  // Your solution\n  return -1\n}\n',
            typescript: 'function binarySearch(items: number[], target: number): number {\n  // Your solution\n  return -1\n}\n',
        },
    },
    {
        id: 2,
        title: 'Matching brackets',
        difficulty: 'Medium',
        topics: ['Stack', 'Strings'],
        status: 'New',
        summary: 'You get a text that contains round, square and curly brackets. Return whether every bracket is closed by one of the same kind, in the right order. Ignore all other characters.',
        examples: [
            { input: 'text = "{a[0]}"', output: 'true' },
            { input: 'text = "(]"', output: 'false' },
        ],
        starter: {
            python: 'def is_paired(text: str) -> bool:\n    # Your solution\n    return False\n',
            javascript: '/**\n * @param {string} text\n * @returns {boolean}\n */\nfunction isPaired(text) {\n  // Your solution\n  return false\n}\n',
            typescript: 'function isPaired(text: string): boolean {\n  // Your solution\n  return false\n}\n',
        },
    },
    {
        id: 3,
        title: 'Knapsack',
        difficulty: 'Hard',
        topics: ['Dynamic programming'],
        status: 'Solved',
        summary: 'You get the weight and value of several items, and the most weight a bag can hold. Each item can be packed once. Return the highest total value that fits.',
        examples: [{ input: 'capacity = 5, weights = [2, 3, 4], values = [3, 4, 6]', output: '7' }],
        starter: {
            python: 'def best_value(capacity: int, weights: list[int], values: list[int]) -> int:\n    # Your solution\n    return 0\n',
            javascript: '/**\n * @param {number} capacity\n * @param {number[]} weights\n * @param {number[]} values\n * @returns {number}\n */\nfunction bestValue(capacity, weights, values) {\n  // Your solution\n  return 0\n}\n',
            typescript: 'function bestValue(capacity: number, weights: number[], values: number[]): number {\n  // Your solution\n  return 0\n}\n',
        },
    },
]
