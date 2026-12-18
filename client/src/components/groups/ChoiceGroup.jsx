export default function ChoiceGroup({
  name,
  legend,
  tag,
  options,
  value,
  onChange,
  variant = "chip",
  multiple = false,
  error,
}) {
  const errorId = `${name}-error`;

  return (
    <fieldset
      className={`choice-group choice-group--${variant}${multiple ? " choice-group--multiple" : ""}`}
    >
      <legend className="wizard-label">
        {legend}
        {tag && (
          <span className={`wizard-tag${tag === "Obligatorio" ? " is-required" : ""}`}>
            {tag}
          </span>
        )}
      </legend>
      <div className="choice-options">
        {options.map((option) => {
          const isSelected = multiple
            ? value.includes(option.value)
            : value === option.value;

          return (
            <label
              key={option.value}
              className={`choice${isSelected ? " is-selected" : ""}`}
            >
              <input
                type={multiple ? "checkbox" : "radio"}
                name={name}
                value={option.value}
                checked={isSelected}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                onChange={() => {
                  if (!multiple) {
                    onChange(option.value);
                  } else if (isSelected) {
                    onChange(value.filter((item) => item !== option.value));
                  } else {
                    onChange([...value, option.value]);
                  }
                }}
              />
              <span className="choice-check" aria-hidden="true" />
              <span className="choice-text">
                <span className="choice-label">{option.label}</span>
                {option.hint && <span className="choice-hint">{option.hint}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className="wizard-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
