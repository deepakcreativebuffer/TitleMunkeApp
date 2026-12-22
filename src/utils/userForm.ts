// Validation for the Add/Edit Agent and Add/Edit Broker forms, same rules and
// messages as the web zod schemas (formSchema/index.js newAgentSchema,
// brokerSchema/agentSchema). Returns the first error, or null.

export const nameError = (name: string): string | null => {
  const v = name.trim();
  if (v.length < 4) {
    return 'Name must be at least 4 characters.';
  }
  if (v.length > 45) {
    return 'Name must be at most 45 characters';
  }
  if (!/^[a-zA-Z\s]+$/.test(v)) {
    return 'Name must contain only letters';
  }
  return null;
};

export const emailError = (email: string): string | null => {
  const v = email.trim();
  if (!v) {
    return 'Email is required';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    return 'Invalid email format';
  }
  return null;
};

// Web utils/constant.jsx team-strength options (sent lowercased).
export const TEAM_STRENGTHS = ['2', '5', '10', '10+', '50+', '100+'];
